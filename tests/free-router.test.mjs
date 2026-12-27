import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";

// Exercise the Convex source with an isolated fake clock and synthetic credentials.
const ts = createRequire(new URL("../backend/package.json", import.meta.url))("typescript");
function compile(name) {
  const source = readFileSync(new URL(`../backend/convex/${name}.ts`, import.meta.url), "utf8");
  return new vm.Script(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText);
}
const routerScript = compile("freeAi");
const safety = {};
compile("integrationSafety").runInNewContext({ exports: safety, URL });

const answer = (content, finish_reason = "stop") =>
  Response.json({ choices: [{ finish_reason, message: { content } }] });
const pair = { GEMINI_API_KEY: "key-one", GROQ_API_KEY: "key-two" };
function setup(env, ...steps) {
  const calls = [];
  let now = 0;
  const router = {};
  routerScript.runInNewContext({
    exports: router, URL, process: { env },
    require(path) { assert.equal(path, "./integrationSafety"); return safety; },
    Date: { now: () => now },
    AbortSignal: { timeout(ms) { return { ms, deadline: now + ms }; } },
    async fetch(url, options) {
      const call = { ...options, url, body: JSON.parse(options.body) };
      calls.push(call);
      const next = steps.shift();
      if (next === "timeout") {
        now = call.signal.deadline;
        throw new DOMException("synthetic timeout", "TimeoutError");
      }
      if (next instanceof Error) throw next;
      return next;
    },
  });
  return { ...router, calls };
}

test("a truncated answer, an empty reply and a website missing JavaScript all fall through", async () => {
  const web = {};
  compile("webGeneration").runInNewContext({ exports: web });
  const bad = '<html><body><script src="app.js"></script></body></html>';
  const good = '<html><body><button>Ready</button></body></html>';
  const router = setup({ ...pair, NVIDIA_API_KEY: "key-three", GITHUB_API_KEY: "key-four" },
    answer("draft", "length"), answer("   "), answer(bad), answer(good));
  const seen = [];
  const result = await router.callFreeModel("system", "prompt", "fast", undefined, [], raw => {
    seen.push(raw);
    web.parseWebFiles(raw);
  });
  assert.equal(result, good);
  assert.deepEqual(seen, [bad, good]);
  assert.equal(router.calls.length, 4);
});

test("the token retry shares one timeout, then the next model can finish", async () => {
  const router = setup(pair, new Response("max_tokens too large", { status: 400 }),
    "timeout", answer("finished"));
  assert.equal(await router.callFreeModel("system", "prompt", "fast"), "finished");
  const [first, retry, second] = router.calls;
  assert.equal(first.body.max_tokens, 16000);
  assert.equal(retry.body.max_tokens, 8000);
  assert.equal(first.signal.ms, 30000);
  assert.equal(first.signal, retry.signal);
  assert.notEqual(first.url, second.url);
  assert.equal(second.body.max_tokens, 16000);
});

test("builds respect a total deadline while a lone provider keeps its full attempt", async () => {
  const router = setup({ ...pair, NVIDIA_API_KEY: "key-three", GITHUB_API_KEY: "key-four" },
    "timeout", "timeout", "timeout", answer("too late"));
  await assert.rejects(router.callFreeModel("s", "p", "balanced"), /budget exhausted/);
  assert.deepEqual(router.calls.map(call => call.signal.ms), [60000, 60000, 60000]);
  const one = setup({ GROQ_API_KEY: "key" }, answer("ok"));
  assert.equal(await one.callFreeModel("s", "p", "fast"), "ok");
  assert.equal(one.calls[0].signal.ms, 120000);
});

test("the proxy recovers after a timeout and invalid success body without accepting paid route options", async () => {
  const router = setup({ ...pair, OPENROUTER_API_KEY: "key-three" },
    "timeout", new Response("bad gateway"), answer("recovered"));
  const messages = [{ role: "user", content: "hello" }];
  const result = await router.freeChatCompletion({
    messages, model: "some-vendor/paid", models: ["some-vendor/paid"], route: "fallback",
    plugins: [{ id: "web" }], provider: { allow_fallbacks: true }, max_tokens: 25,
  });
  assert.equal(result.status, 200);
  assert.equal(JSON.parse(result.body).choices[0].message.content, "recovered");
  assert.equal(router.calls.length, 3);
  const request = router.calls[2];
  assert.match(request.body.model, /:free$/);
  assert.deepEqual(request.body, { messages, model: request.body.model, max_tokens: 25 });
  assert.equal(request.redirect, "error");
});

test("a chain of chat timeouts has a bounded wait and returns a timeout", async () => {
  const router = setup({ ...pair, NVIDIA_API_KEY: "key-three", GITHUB_API_KEY: "key-four" },
    "timeout", "timeout", "timeout", "timeout");
  const response = await router.freeChatCompletion({ messages: [{ role: "user", content: "hello" }] });
  assert.equal(response.status, 504);
  assert.deepEqual(router.calls.map(call => call.signal.ms), [15000, 15000, 15000, 10000]);
});

test("invalid proxy requests use no quota and valid requests respect the configured token ceiling", async () => {
  const router = setup({ ...pair, FREE_MODEL_MAX_TOKENS: "100" }, answer("ok"));
  const messages = [{ role: "user", content: "hello" }];
  for (const input of [null, [], { messages: [] }, { messages: [null] }, { messages, stream: true }]) {
    assert.equal((await router.freeChatCompletion(input)).status, 400);
  }
  assert.equal(router.calls.length, 0);
  assert.equal((await router.freeChatCompletion({ messages, max_completion_tokens: 9999 })).status, 200);
  assert.equal(router.calls[0].body.max_completion_tokens, 100);
  assert.equal(router.calls[0].body.max_tokens, undefined);
});

test("preferred, rate-limited and missing models each get one try before a healthy provider", async () => {
  const router = setup({ ...pair, NVIDIA_API_KEY: "key-three", GITHUB_API_KEY: "key-four" },
    new Response("", { status: 401 }), new Response("", { status: 429 }),
    new Response("", { status: 404 }), answer("ok"));
  assert.equal(await router.callFreeModel("s", "p", "smart", "github"), "ok");
  assert.deepEqual(router.calls.map(call => new URL(call.url).hostname),
    ["models.github.ai", "generativelanguage.googleapis.com", "api.groq.com", "integrate.api.nvidia.com"]);
  assert.ok(router.calls.every(call => call.signal.ms === 90000));
});

test("provider bodies, raw transport errors and parser diagnostics stay out of user errors", async () => {
  const failures = () => [new Response("leaked-key-one", { status: 503 }),
    new Error("leaked-key-two"), answer("invalid generated code")];
  const router = setup({ ...pair, GITHUB_API_KEY: "key-three" }, ...failures());
  await assert.rejects(router.callFreeModel("s", "p", "smart", undefined, [], () => {
    throw new Error("leaked-source-code");
  }), error => /503/.test(error.message) && /invalid/.test(error.message) && !/leaked/.test(error.message));
  const proxy = setup(pair, ...failures());
  const response = await proxy.freeChatCompletion({ messages: [{ role: "user", content: "hello" }] });
  assert.equal(response.status, 502);
  assert.doesNotMatch(response.body, /leaked/);
});

test("known metered configuration, excluded models and paid OpenRouter overrides are skipped", () => {
  const router = setup({
    GITHUB_API_KEY: "key",
    CEREBRAS_API_KEY: "key",
    OPENROUTER_API_KEY: "key", OPENROUTER_SMART_MODEL: "vendor/paid",
    OPENROUTER_FAST_MODEL: "vendor/paid:online:free",
    NVIDIA_API_KEY: "key", NVIDIA_SMART_MODEL: "deepseek/DeepSeek-V3",
    CLOUDFLARE_API_KEY: "key", CLOUDFLARE_ACCOUNT_ID: "account",
    CLOUDFLARE_SMART_MODEL: "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b",
  });
  assert.deepEqual(Array.from(router.freeChain("smart"), ep => ep.model), ["openai/gpt-4o-mini"]);
  assert.equal(router.freeChain("fast").some(ep => ep.name === "openrouter"), false);
  const optIn = setup({ CEREBRAS_API_KEY: "key", PETRABLE_CEREBRAS_FREE_ONLY: "true" });
  assert.equal(optIn.freeChain("balanced")[0].name, "cerebras");
});

test("custom providers cannot restore blocked routes", async () => {
  const router = setup(pair);
  for (const [host, model] of [
    ["models.example.invalid", "DeepSeek-R1"], ["api.deepseek.com", "alias"],
    ["openrouter.ai", "vendor/paid"], ["api.cerebras.ai", "alias"],
  ]) {
    const custom = [{ name: "demo", url: `https://${host}/v1/chat/completions`, model, keyEnv: "", tier: "fast" }];
    await assert.rejects(router.callFreeModel("s", "p", "fast", "custom:demo", custom), /unavailable/);
  }
  assert.equal(router.calls.length, 0);
});

test("prototype properties are never accepted as model or provider identifiers", () => {
  const models = {};
  compile("models").runInNewContext({ exports: models });
  const router = setup({ ...pair, CONSTRUCTOR_API_KEY: "key" });
  for (const key of ["constructor", "__proto__", "toString"]) {
    assert.equal(models.isAllowedModel(key), false);
    assert.equal(models.resolveModel(key), "balanced");
    assert.equal(models.preferredProvider(key), undefined);
    assert.deepEqual(Array.from(router.freeChain("fast", key), ep => ep.name), ["groq", "gemini"]);
  }
});
