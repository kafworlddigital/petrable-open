import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";

const require = createRequire(new URL("../backend/package.json", import.meta.url));
const ts = require("typescript"); // Existing locked development dependency.
function load(name, globals = {}) {
  const source = readFileSync(new URL(`../backend/convex/${name}.ts`, import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, URL, AbortSignal, ...globals }, { timeout: 1000 });
  return exports;
}
const policy = load("integrationSafety");
const binding = JSON.stringify({ DEMO_MODEL_KEY: "https://models.example.invalid" });
const provider = { name: "demo", url: "https://models.example.invalid/v1/chat/completions", model: "synthetic-model", keyEnv: "DEMO_MODEL_KEY", tier: "fast" };
const privateRepo = { private: true, full_name: "example/demo" };

test("keyless HTTPS providers need no binding; credentials and non-HTTPS URLs are rejected", () => {
  const endpoint = policy.validateCustomProviderEndpoint(provider.url, "", "malformed unused configuration");
  assert.equal(endpoint.keyEnv, "");
  assert.equal(endpoint.url, provider.url);
  for (const url of ["http://models.example.invalid/api", "https://user:password@models.example.invalid/api", `${provider.url}#fragment`, "not a URL"]) {
    assert.throws(() => policy.validateCustomProviderEndpoint(url, "", undefined), /HTTPS|credentials/);
  }
});

test("keyed provider binding uses exact canonical HTTPS origin, including port", () => {
  assert.equal(policy.validateCustomProviderEndpoint(provider.url, "DEMO_MODEL_KEY", binding).keyEnv, "DEMO_MODEL_KEY");
  for (const url of ["https://elsewhere.example.invalid/v1/chat/completions", "https://models.example.invalid.evil.invalid/api", "https://models.example.invalid:8443/api"]) {
    assert.throws(() => policy.validateCustomProviderEndpoint(url, "DEMO_MODEL_KEY", binding), /not authorised/);
  }
  assert.throws(() => policy.validateCustomProviderEndpoint(provider.url, "GITHUB_TOKEN", binding), /not bound/);
  assert.throws(() => policy.validateCustomProviderEndpoint(provider.url, "DEMO_MODEL_KEY", undefined), /operator JSON origin binding/);
  assert.throws(() => policy.validateCustomProviderEndpoint(provider.url, "DEMO_MODEL_KEY", "[]"), /not bound/);
  assert.throws(() => policy.validateCustomProviderEndpoint(provider.url, "DEMO_MODEL_KEY", JSON.stringify({ DEMO_MODEL_KEY: "https://models.example.invalid/a-path" })), /not authorised/);
});

function modelRouter(env, fetch) {
  return load("freeAi", { process: { env }, fetch, require: path => {
    assert.equal(path, "./integrationSafety");
    return policy;
  } });
}
const answer = () => Promise.resolve({ ok: true, json: async () => ({ choices: [{ message: { content: "synthetic answer" } }] }) });

test("saved custom providers never receive prompts when a built-in model is selected", async () => {
  const requests = [];
  const env = { GEMINI_API_KEY: "SYNTHETIC-GEMINI-KEY" };
  Object.defineProperty(env, "DEMO_MODEL_KEY", { get() { throw new Error("Unselected custom credential must not be read"); } });
  const router = modelRouter(env, (url, options) => { requests.push({ url, options }); return answer(); });
  assert.equal(await router.callFreeModel("synthetic", "synthetic", "smart", "gemini", [provider]), "synthetic answer");
  assert.equal(requests.length, 1);
  assert.equal(new URL(requests[0].url).hostname, "generativelanguage.googleapis.com");
});

test("a selected custom model does not route to other saved custom endpoints", async () => {
  const requests = [];
  const router = modelRouter({}, (url) => { requests.push(url); return answer(); });
  const other = { ...provider, name: "other", url: "https://other.example.invalid/api" };
  assert.equal(await router.callFreeModel("synthetic", "synthetic", "fast", "custom:demo", [other, { ...provider, keyEnv: "" }]), "synthetic answer");
  assert.deepEqual(requests, [provider.url]);
  await assert.rejects(router.callFreeModel("synthetic", "synthetic", "fast", "custom:missing", [other]), /selected custom model is unavailable/);
});

test("unbound existing provider is rejected before reading its secret or issuing a request", async () => {
  let reads = 0, requests = 0;
  const env = {};
  Object.defineProperty(env, "DEMO_MODEL_KEY", { get() { reads += 1; return "SYNTHETIC-CREDENTIAL"; } });
  const router = modelRouter(env, () => { requests += 1; return answer(); });
  await assert.rejects(router.callFreeModel("synthetic", "synthetic", "fast", "custom:demo", [provider]), /operator JSON origin binding/);
  assert.equal(reads, 0);
  assert.equal(requests, 0);
});

test("actual custom request preserves keyless support and refuses redirects", async () => {
  const requests = [];
  const router = modelRouter({}, (url, options) => { requests.push({ url, options }); return answer(); });
  assert.equal(await router.callFreeModel("synthetic", "synthetic", "fast", "custom:demo", [{ ...provider, keyEnv: "" }]), "synthetic answer");
  assert.equal(requests[0].url, provider.url);
  assert.equal(Object.hasOwn(requests[0].options.headers, "Authorization"), false);
  assert.equal(requests[0].options.redirect, "error");
});

test("origin binding is rechecked immediately before request after credential lookup", async () => {
  let requests = 0;
  const env = { PETRABLE_PROVIDER_KEY_ORIGINS: binding };
  Object.defineProperty(env, "DEMO_MODEL_KEY", { get() {
    delete env.PETRABLE_PROVIDER_KEY_ORIGINS;
    return "SYNTHETIC-CREDENTIAL";
  } });
  const router = modelRouter(env, () => { requests += 1; return answer(); });
  await assert.rejects(router.callFreeModel("synthetic", "synthetic", "fast", "custom:demo", [provider]), /operator JSON origin binding/);
  assert.equal(requests, 0);
});

test("GitHub existing public, unknown or mismatched destinations fail closed", async () => {
  for (const metadata of [{ ...privateRepo, private: false }, { full_name: "example/demo" }, { private: true, full_name: "different/repo" }]) {
    const calls = [];
    await assert.rejects(policy.requirePrivateGitHubRepository(async (path, options) => {
      calls.push({ path, options }); return metadata;
    }, "example", "demo", true), /verified private/);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].options, undefined);
  }
});

test("only an actual repository 404 permits private creation; metadata is verified after creation", async () => {
  const calls = [];
  const request = async (path, options) => {
    calls.push({ path, options });
    if (calls.length === 1) throw new policy.GitHubResponseError(404);
    return privateRepo;
  };
  await policy.requirePrivateGitHubRepository(request, "example", "demo", true);
  assert.equal(calls.length, 3);
  assert.equal(calls[1].path, "/user/repos");
  assert.equal(calls[1].options.method, "POST");
  assert.equal(JSON.parse(calls[1].options.body).private, true);
  assert.equal(calls[2].path, "/repos/example/demo");
  for (const status of [401, 403, 422, 500]) {
    let count = 0;
    await assert.rejects(policy.requirePrivateGitHubRepository(async () => {
      count += 1; throw new policy.GitHubResponseError(status);
    }, "example", "demo", true), error => error.status === status);
    assert.equal(count, 1, `status ${status} must not create a repository`);
  }
});

test("private creation response alone cannot authorise file writes", async () => {
  let count = 0;
  await assert.rejects(policy.requirePrivateGitHubRepository(async () => {
    count += 1;
    if (count === 1) throw new policy.GitHubResponseError(404);
    return { ...privateRepo, private: false };
  }, "example", "demo", true), /verified private/);
  assert.equal(count, 3);
});

test("each content write rechecks visibility and uses a confined encoded file path", async () => {
  const calls = [];
  await policy.writePrivateGitHubContent(async (path, options) => {
    calls.push({ path, options }); return privateRepo;
  }, "example", "demo", "screens/main view.html", { content: "synthetic" });
  assert.equal(calls[0].path, "/repos/example/demo");
  assert.equal(calls[1].path, "/repos/example/demo/contents/screens/main%20view.html");
  assert.equal(calls[1].options.method, "PUT");
  let requests = 0;
  await assert.rejects(policy.writePrivateGitHubContent(async () => {
    requests += 1; return { ...privateRepo, private: false };
  }, "example", "demo", "index.html", { content: "synthetic" }), /verified private/);
  assert.equal(requests, 1);
  for (const path of ["/index.html", "../index.html", "a/../../index.html", "a/./index.html", "a//index.html", "a\\index.html"]) {
    assert.throws(() => policy.encodeGitHubContentPath(path), /relative file paths/);
  }
});
