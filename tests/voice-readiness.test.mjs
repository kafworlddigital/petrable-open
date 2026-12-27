import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";

const ts = createRequire(new URL("../backend/package.json", import.meta.url))("typescript");
const scripts = new Map();
for (const name of ["integrationSafety", "freeAi", "system", "voice"]) {
  const source = readFileSync(new URL(`../backend/convex/${name}.ts`, import.meta.url), "utf8");
  scripts.set(name, new vm.Script(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText));
}
const audioBase64 = Buffer.alloc(1024).toString("base64");
function setup(env, reply) {
  const calls = [];
  const modules = {
    "convex/values": { v: new Proxy({}, { get: () => () => null }) },
    "./_generated/server": { query: x => x, action: x => x },
  };
  for (const [name, script] of scripts) {
    const exports = {};
    script.runInNewContext({
      exports, URL, Buffer, FormData, Blob, AbortSignal, process: { env },
      require(id) { assert.ok(Object.hasOwn(modules, id), id); return modules[id]; },
      async fetch(url, options) {
        calls.push({ url, ...options });
        if (reply instanceof Error) throw reply;
        return reply;
      },
    });
    modules[`./${name}`] = exports;
  }
  return {
    calls,
    status: async () => ({ ...await modules["./system"].status.handler() }),
    transcribe: () => modules["./voice"].transcribe.handler({}, { audioBase64 }),
  };
}

const off = { webBuildsReady: false, mobileBuildsReady: false, voiceReady: false, aiGatewayReady: false };
const buildKeys = { DAYTONA_API_KEY: "sandbox", KEITHABLE_MAC_WORKER_ENABLED: "1" };

test("an OpenAI key alone never enables voice or receives audio", async () => {
  const service = setup({ OPENAI_API_KEY: "unused" }, Response.json({ text: "unexpected" }));
  assert.deepEqual(await service.status(), off);
  await assert.rejects(service.transcribe(), /GROQ_API_KEY/);
  assert.equal(service.calls.length, 0);
});

test("Groq failures never send recordings to a paid fallback or expose provider details", async () => {
  for (const reply of [new Response("sensitive body", { status: 429 }),
    new Error("sensitive transport error"), new Response("sensitive invalid JSON"),
    Response.json({ text: { detail: "sensitive object" } })]) {
    const service = setup({ GROQ_API_KEY: "voice", OPENAI_API_KEY: "unused" }, reply);
    await assert.rejects(service.transcribe(), error =>
      /transcri/i.test(error.message) && !/sensitive/.test(error.message));
    assert.deepEqual(service.calls.map(call => new URL(call.url).hostname), ["api.groq.com"]);
  }
});

test("a Groq recording uses the selected Whisper model and never follows redirects", async () => {
  const service = setup({ GROQ_API_KEY: "  voice  ", GROQ_WHISPER_MODEL: "whisper-large-v3-turbo" },
    Response.json({ text: "  Make a shop. " }));
  assert.equal((await service.transcribe()).text, "Make a shop.");
  assert.equal(service.calls.length, 1);
  const request = service.calls[0];
  assert.equal(request.redirect, "error");
  assert.equal(request.headers.Authorization, "Bearer voice");
  assert.equal(request.body.get("model"), "whisper-large-v3-turbo");
  assert.equal(request.body.get("file").size, 1024);
});

test("build infrastructure alone and ineligible credentials never show ready", async () => {
  for (const env of [{}, { GROQ_API_KEY: "   " }, { CEREBRAS_API_KEY: "metered" },
    { CLOUDFLARE_API_KEY: "no-account" },
    { OPENROUTER_API_KEY: "key", OPENROUTER_BALANCED_MODEL: "vendor/paid" },
    { GEMINI_API_KEY: "key", GEMINI_BALANCED_MODEL: "DeepSeek-V3" }]) {
    assert.deepEqual(await setup({ ...env, ...buildKeys }).status(), off);
  }
});

test("every eligible built-in route can support web, mobile and chat without probing providers", async () => {
  for (const env of [{ NVIDIA_API_KEY: "key" }, { GITHUB_API_KEY: "key" }, { GEMINI_API_KEY: "key" },
    { OPENROUTER_API_KEY: "key" }, { CEREBRAS_API_KEY: "key", PETRABLE_CEREBRAS_FREE_ONLY: "true" },
    { CLOUDFLARE_API_KEY: "key", CLOUDFLARE_ACCOUNT_ID: "account" }]) {
    const service = setup({ ...env, ...buildKeys });
    assert.deepEqual(await service.status(), { ...off, webBuildsReady: true, mobileBuildsReady: true, aiGatewayReady: true });
    assert.equal(service.calls.length, 0);
  }
});

test("readiness distinguishes model, voice, sandbox and native build prerequisites", async () => {
  const env = { GROQ_API_KEY: "key", DAYTONA_API_KEY: "  ", CHORUS_API_KEY: "key", CHORUS_USER_ID: "  " };
  const service = setup(env);
  const ready = { ...off, aiGatewayReady: true, voiceReady: true };
  assert.deepEqual(await service.status(), ready);
  env.CHORUS_USER_ID = "user";
  assert.deepEqual(await service.status(), { ...ready, mobileBuildsReady: true });
  env.GROQ_BALANCED_MODEL = "DeepSeek-R1";
  assert.deepEqual(await service.status(), { ...off, voiceReady: true });
});

test("native connection rows separate model and web readiness and preserve unknown status", t => {
  const swift = name => readFileSync(new URL(`../ios/Sources/${name}.swift`, import.meta.url), "utf8");
  const home = swift("HomeView");
  const status = swift("Models").match(/struct SystemStatus:[\s\S]*?\n}/)[0];
  const freeAI = home.slice(home.indexOf('name: "Free AI"'), home.indexOf('name: "Daytona"'));
  assert.match(freeAI, /label\(status\.aiGatewayReady,/);
  assert.doesNotMatch(freeAI, /webBuildsReady/);
  assert.match(home, /guard let ready else \{ return "Unknown" \}/);
  assert.match(home, /Text\(status\.buildSummary\)/);
  assert.doesNotMatch(home, /Web builds are ready/);
  assert.match(home, /vm\.systemStatus\.missingMobileBuilder/);
  assert.doesNotMatch(status, /Ready: true/);

  // The Linux acceptance runner also has Swift. Windows still checks the UI bindings.
  const result = spawnSync("swift", ["-"], { encoding: "utf8", timeout: 30000, input: `
import Foundation
${status}
precondition(SystemStatus.unknown.webBuildsReady == nil && !SystemStatus.unknown.missingMobileBuilder)
let json = #"{"webBuildsReady":false,"mobileBuildsReady":false,"voiceReady":true,"aiGatewayReady":false}"#
let state = try JSONDecoder().decode(SystemStatus.self, from: Data(json.utf8))
precondition(state != .unknown && !state.missingMobileBuilder && state.buildSummary.contains("custom provider"))
let web = SystemStatus(webBuildsReady:true,mobileBuildsReady:false,voiceReady:false,aiGatewayReady:true)
precondition(web.missingMobileBuilder && web.buildSummary.hasPrefix("Web builds are configured"))
` });
  if (result.error?.code === "ENOENT") t.diagnostic("Source bindings only. Swift is unavailable here.");
  else assert.equal(result.status, 0, result.stderr || result.error?.message);
});
