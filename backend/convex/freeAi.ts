// Use free-only accounts. A model name alone cannot establish account billing.
//
// Every provider below speaks the OpenAI chat-completions shape, so one
// request format serves all of them. Requests walk an ordered chain
// (Gemini → Groq → NVIDIA → GitHub Models → OpenRouter → Cerebras →
// Cloudflare, with "fast" starting on Groq); a provider with no API key is
// skipped, and a usable failure falls through to the next free endpoint.
// All keys live as Convex env vars — none ship in apps.

import { PROVIDER_KEY_ORIGINS_ENV, validateCustomProviderEndpoint } from "./integrationSafety";

export type FreeTier = "fast" | "balanced" | "smart";

type FreeProvider =
  | "gemini"
  | "groq"
  | "openrouter"
  | "nvidia"
  | "github"
  | "cerebras"
  | "cloudflare";

type FreeEndpoint = {
  name: string;
  url: string;
  key: string;
  model: string;
  customKeyEnv?: string;
};

/// A user-added OpenAI-compatible provider (see convex/providers.ts). The
/// API key itself never lives in the database — `keyEnv` names the Convex
/// env var holding it.
export type CustomProvider = {
  name: string;
  url: string;
  model: string;
  keyEnv: string;
  tier: FreeTier;
};

const PROVIDER_URLS: Record<FreeProvider, string | ((acct: string) => string)> = {
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  groq: "https://api.groq.com/openai/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
  nvidia: "https://integrate.api.nvidia.com/v1/chat/completions",
  github: "https://models.github.ai/inference/chat/completions",
  cerebras: "https://api.cerebras.ai/v1/chat/completions",
  cloudflare: (acct) =>
    `https://api.cloudflare.com/client/v4/accounts/${acct}/ai/v1/chat/completions`,
};

// Leave time for an optional review, sandbox startup and preview checks.
// For a lone build provider there is no faster route to try.
const BUILD_ATTEMPT_MS = { fast: 30_000, balanced: 60_000, smart: 90_000 };
const BUILD_BUDGET_MS = 180_000;
const CHAT_BUDGET_MS = 55_000;

function readEnv(name: string): string | undefined {
  const raw = process.env[name];
  return raw && raw.trim() ? raw.trim() : undefined;
}

function defaultModel(provider: FreeProvider, tier: FreeTier): string {
  // Catalogue defaults can be overridden per tier as provider availability changes.
  if (provider === "gemini") return "gemini-3.8-flash";
  if (provider === "groq") return tier === "fast" ? "openai/gpt-oss-20b" : "openai/gpt-oss-120b";
  if (provider === "openrouter")
    return tier === "smart"
      ? "nvidia/nemotron-3-ultra-550b-a55b:free"
      : "nvidia/nemotron-3.5-lightning:free";
  if (provider === "nvidia")
    return tier === "smart" ? "nvidia/nemotron-3-ultra-550b-a55b" : "nvidia/nemotron-3.5-lightning-30b-a3b";
  if (provider === "github") return "openai/gpt-4o-mini";
  if (provider === "cerebras") return tier === "fast" ? "llama-3.1-8b" : "llama-3.3-70b";
  return tier === "fast" ? "@cf/meta/llama-3.1-8b-instruct" : "@cf/meta/llama-3.3-70b-instruct";
}

// Apply the same restrictions to saved custom endpoints and env overrides.
function allowedRoute(url: string, model: string): boolean {
  if (!model || /deep[\s_-]*seek/i.test(model) || /deep[\s_-]*seek/i.test(url)) return false;
  const target = new URL(url);
  const host = target.hostname.toLowerCase().replace(/\.$/, "");
  if (/(^|\.)openrouter\.ai$/.test(host)) {
    // A single explicit free model. No paid variants, add-ons or auto routing.
    return !target.search && /^(?!openrouter\/)[a-z0-9._-]+\/[a-z0-9._-]+:free$/i.test(model);
  }
  // The original installation recorded a metered Cerebras account.
  if (/(^|\.)cerebras\.ai$/.test(host)) return readEnv("PETRABLE_CEREBRAS_FREE_ONLY") === "true";
  return host !== "api.openai.com" && host !== "api.anthropic.com";
}

function endpoint(provider: FreeProvider, tier: FreeTier): FreeEndpoint | null {
  const keyEnv = `${provider.toUpperCase()}_API_KEY`;
  const modelEnv = `${provider.toUpperCase()}_${tier.toUpperCase()}_MODEL`;
  const key = readEnv(keyEnv);
  if (!key) return null;
  const spec = PROVIDER_URLS[provider];
  let url: string;
  if (typeof spec === "function") {
    const acct = readEnv("CLOUDFLARE_ACCOUNT_ID");
    if (!acct) return null;
    url = spec(acct);
  } else {
    url = spec;
  }
  const model = readEnv(modelEnv) ?? defaultModel(provider, tier);
  return allowedRoute(url, model) ? { name: provider, url, key, model } : null;
}

/// Validate before reading any credential. Keyless providers send no bearer
/// header; keyed providers require an operator origin binding even for old rows.
function customEndpoint(p: CustomProvider): FreeEndpoint | null {
  const endpoint = validateCustomProviderEndpoint(p.url, p.keyEnv, readEnv(PROVIDER_KEY_ORIGINS_ENV));
  if (!allowedRoute(endpoint.url, p.model.trim())) return null;
  const key = endpoint.keyEnv ? readEnv(endpoint.keyEnv) : "";
  if (endpoint.keyEnv && !key) return null;
  return { name: `custom:${p.name}`, url: endpoint.url, key: key ?? "", model: p.model.trim(), customKeyEnv: endpoint.keyEnv };
}

/// Ordered fallback chain for a tier. Providers without keys drop out.
/// `prefer` (from the selected model key) is tried first, then the default
/// order — a preference, never a pin, so the chain still covers failures.
export function freeChain(tier: FreeTier, prefer?: string): FreeEndpoint[] {
  const order: FreeProvider[] =
    tier === "fast"
      ? ["groq", "gemini", "nvidia", "github", "openrouter", "cerebras", "cloudflare"]
      : ["gemini", "groq", "nvidia", "github", "openrouter", "cerebras", "cloudflare"];
  const first =
    prefer && Object.hasOwn(PROVIDER_URLS, prefer) ? [prefer as FreeProvider] : [];
  const ranked = [...first, ...order.filter((p) => !first.includes(p))];
  return ranked.map((p) => endpoint(p, tier)).filter((e): e is FreeEndpoint => e !== null);
}

/// Best-effort mapping of whatever model id a generated app asked the
/// `/ai/*` proxy for onto a free tier (the id itself is rewritten anyway).
export function tierForModelHint(model: string | undefined): FreeTier {
  if (!model) return "balanced";
  const m = model.toLowerCase();
  if (/pro|opus|sonnet|smart|o[0-9]|gpt-5/.test(m)) return "smart";
  if (/haiku|mini|flash|instant|8b|fast/.test(m)) return "fast";
  return "balanced";
}

function maxTokens(): number {
  const raw = Number(readEnv("FREE_MODEL_MAX_TOKENS"));
  return Number.isSafeInteger(raw) && raw > 0 ? raw : 16_000;
}

function isTimeout(err: unknown): boolean {
  return !!err && typeof err === "object" && "name" in err &&
    (err.name === "TimeoutError" || err.name === "AbortError");
}

// Only local diagnostics may reach project logs or a public proxy response.
class ProviderFailure extends Error {}

// Some providers (Cerebras, Groq) sit behind a WAF that rejects requests with
// no browser-like User-Agent, returning a Cloudflare "error code: 1010" 403.
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36";

async function requestCompletion(
  ep: FreeEndpoint,
  payload: Record<string, unknown>,
  signal: AbortSignal
): Promise<Response> {
  if (ep.customKeyEnv !== undefined) {
    try {
      validateCustomProviderEndpoint(ep.url, ep.customKeyEnv, readEnv(PROVIDER_KEY_ORIGINS_ENV));
    } catch {
      throw new ProviderFailure("Check the operator JSON origin binding for this key");
    }
  }
  return fetch(ep.url, {
    method: "POST",
    headers: {
      ...(ep.key ? { Authorization: `Bearer ${ep.key}` } : {}),
      "Content-Type": "application/json",
      "User-Agent": USER_AGENT,
    },
    body: JSON.stringify({ ...payload, model: ep.model }),
    signal,
    redirect: "error",
  });
}

/// One provider attempt: tolerates a provider rejecting the token budget by
/// retrying once at a lower `max_tokens`, otherwise surfaces the failure so
/// the chain can fall through.
async function attempt(
  ep: FreeEndpoint,
  payload: Record<string, unknown>,
  signal: AbortSignal
) {
  const body = { ...payload };
  const tokenField = body.max_completion_tokens === undefined ? "max_tokens" : "max_completion_tokens";
  body[tokenField] ??= maxTokens();
  // Abliteration-class gateways reason by default and can return a null
  // message; ask for the answer only. Harmless for other OpenAI-compatible
  // endpoints, which ignore unknown fields.
  if (ep.name.startsWith("custom:")) body.thinking = false;
  for (let round = 0; round < 2; round++) {
    const res = await requestCompletion(ep, body, signal);
    if (res.ok) {
      const data = (await res.json()) as {
        choices?: { finish_reason?: string; message?: { content?: string } }[];
      } | null;
      const choice = data?.choices?.[0];
      if (/^(length|max_tokens)$/i.test(choice?.finish_reason ?? "")) {
        throw new ProviderFailure("truncated response");
      }
      const text = choice?.message?.content;
      if (typeof text !== "string" || !text.trim()) throw new ProviderFailure("empty response");
      return { text, data, status: res.status };
    }
    const text = await res.text();
    const budgetRejected =
      res.status === 400 && round === 0 && Number(body[tokenField]) > 8_000 &&
      /max_tokens|max_completion_tokens|tokens|too long|length/i.test(text);
    if (budgetRejected) {
      body[tokenField] = 8_000;
      continue;
    }
    if (res.status === 401 || res.status === 403) throw new ProviderFailure(`key rejected (${res.status})`);
    if (res.status === 404) throw new ProviderFailure("model not available (404)");
    if (res.status === 429) throw new ProviderFailure("rate limited (429)");
    throw new ProviderFailure(`HTTP ${res.status}`);
  }
  throw new ProviderFailure("token budget rejected twice");
}

// Keep requests serial so a successful provider never consumes a second quota.
async function route(
  chain: FreeEndpoint[],
  payload: Record<string, unknown>,
  budgetMs: number,
  attemptMs: number,
  validate?: (raw: string) => void
) {
  const deadline = Date.now() + budgetMs;
  const failures: string[] = [];
  let timedOut = false;
  for (const ep of chain) {
    const remaining = deadline - Date.now();
    if (remaining < 1_000) {
      timedOut = true;
      failures.push("time budget exhausted");
      break;
    }
    const signal = AbortSignal.timeout(Math.min(remaining, attemptMs));
    try {
      const result = await attempt(ep, payload, signal);
      try {
        validate?.(result.text);
      } catch {
        throw new ProviderFailure("invalid generated app");
      }
      return { ok: true, result } as const;
    } catch (err) {
      const timeout = signal.aborted || isTimeout(err);
      timedOut ||= timeout;
      const reason = timeout ? "timed out" :
        err instanceof ProviderFailure ? err.message : "connection or response error";
      failures.push(`${ep.customKeyEnv !== undefined ? "custom" : ep.name}: ${reason}`);
    }
  }
  return { ok: false, timedOut, detail: failures.join(" · ") } as const;
}

/// Validate generated files before accepting a provider's output.
export async function callFreeModel(
  system: string,
  user: string,
  tier: FreeTier,
  prefer?: string,
  custom: CustomProvider[] = [],
  validate?: (raw: string) => void
): Promise<string> {
  // A saved custom provider is used only when explicitly selected. Merely
  // adding one must never redirect prompts away from the chosen built-in model.
  let chain: FreeEndpoint[];
  if (prefer && prefer.startsWith("custom:")) {
    const selected = custom.find((provider) => `custom:${provider.name}` === prefer);
    const endpoint = selected ? customEndpoint(selected) : null;
    if (!endpoint) throw new Error("The selected custom model is unavailable");
    chain = [endpoint, ...freeChain(tier)];
  } else {
    chain = freeChain(tier, prefer);
  }
  if (chain.length === 0) {
    throw new Error(
      "No eligible AI endpoint is available. Check free provider keys and model overrides on the Convex deployment."
    );
  }
  const payload = {
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  };
  const attemptMs = chain.length === 1 ? 120_000 : BUILD_ATTEMPT_MS[tier];
  const outcome = await route(chain, payload, BUILD_BUDGET_MS, attemptMs, validate);
  if (!outcome.ok) throw new Error(`Every free model provider failed — ${outcome.detail}`);
  return outcome.result.text;
}

/// OpenAI-compatible passthrough for the `/ai/*` proxy used by generated
/// apps: the requested model id is rewritten to the free chain's pick and
/// the answer comes back in the same OpenAI shape.
export async function freeChatCompletion(
  payload: Record<string, unknown>
): Promise<{ status: number; body: string }> {
  if (!Array.isArray(payload?.messages) || !payload.messages.length || payload.stream ||
      payload.messages.some(message => typeof message?.role !== "string" || typeof message?.content !== "string")) {
    return { status: 400, body: JSON.stringify({ error: "Expected non-streaming chat messages" }) };
  }
  const tier = tierForModelHint(
    typeof payload.model === "string" ? (payload.model as string) : undefined
  );
  const chain = freeChain(tier);
  if (chain.length === 0) {
    return {
      status: 500,
      body: JSON.stringify({
        error: "No eligible free AI endpoint is configured",
      }),
    };
  }
  // Forward text chat settings only. Clients cannot add model fallback lists,
  // paid plugins or provider overrides alongside the server-selected model.
  const base: Record<string, unknown> = { messages: payload.messages };
  for (const field of ["temperature", "top_p", "stop", "response_format", "seed", "frequency_penalty", "presence_penalty"]) {
    if (payload[field] !== undefined) base[field] = payload[field];
  }
  const tokenField = payload.max_completion_tokens === undefined ? "max_tokens" : "max_completion_tokens";
  const requested = payload[tokenField];
  if (typeof requested === "number" && Number.isSafeInteger(requested) && requested > 0) {
    base[tokenField] = Math.min(requested, maxTokens());
  }
  const outcome = await route(chain, base, CHAT_BUDGET_MS, 15_000);
  if (outcome.ok) return { status: outcome.result.status, body: JSON.stringify(outcome.result.data) };
  return {
    status: outcome.timedOut ? 504 : 502,
    body: JSON.stringify({
      error: "All free AI providers failed",
      detail: outcome.detail,
    }),
  };
}
