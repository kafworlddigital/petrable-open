import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../ios/Sources/Resources/preview-inspector.js", import.meta.url), "utf8");
const session = "00000000-0000-4000-8000-000000000001";

function preview({ origin = "https://demo.example", href = `${origin}/app?private=secret`, local = false, subframe = false, fetchResult } = {}) {
  const messages = [], calls = [], listeners = new Map();
  let clock = 100;
  class MockXHR {
    constructor() { this.status = 204; this.listeners = new Map(); }
    open(...args) { this.openArgs = args; }
    send(...args) { this.sendArgs = args; clock += 15; this.listeners.get("loadend")?.(); }
    addEventListener(name, fn) { this.listeners.set(name, fn); }
    removeEventListener(name, fn) { if (this.listeners.get(name) === fn) this.listeners.delete(name); }
  }
  const console = Object.fromEntries(["log", "debug", "info", "warn", "error"].map(level => [level, (...args) => { calls.push({ level, args }); return "original"; }]));
  const context = vm.createContext({
    URL, Request, Reflect, Date, Set, WeakMap, Object, Number, Math,
    location: { origin, href }, console, XMLHttpRequest: MockXHR,
    performance: { now: () => clock },
    fetch: (...args) => { calls.push({ fetchArgs: args }); clock += 12; return fetchResult ? fetchResult(...args) : Promise.resolve({ status: 201, body: "PRIVATE RESPONSE" }); },
    addEventListener: (name, fn) => listeners.set(name, fn),
    webkit: { messageHandlers: { metadata: { postMessage: value => messages.push(JSON.parse(JSON.stringify(value))) } } },
    __PETRABLE_PREVIEW_INSPECTOR_CONFIG__: { session, handler: "metadata", origin: "https://demo.example", localHTML: local },
  });
  context.window = context;
  context.self = context;
  context.top = subframe ? {} : context;
  vm.runInContext(source, context);
  return { context, messages, calls, listeners, events: () => messages.filter(event => event.kind !== "ready") };
}

test("console/error capture records categories without touching private arguments", () => {
  const p = preview();
  const secret = { toString() { throw new Error("must not inspect"); }, password: "TOP SECRET" };
  assert.equal(p.context.console.warn(secret, "private name"), "original");
  p.listeners.get("error")({ message: "PRIVATE ERROR", filename: "https://secret.example/path?key=secret" });
  p.listeners.get("unhandledrejection")({ reason: new Error("PRIVATE REJECTION") });
  assert.deepEqual(p.events().map(({ kind, level }) => ({ kind, ...(level ? { level } : {}) })), [
    { kind: "console", level: "warn" }, { kind: "javascript-error" }, { kind: "javascript-error" },
  ]);
  assert.equal(p.calls[0].args[0], secret);
  assert.doesNotMatch(JSON.stringify(p.messages), /SECRET|private name|PRIVATE ERROR|secret\.example/);
});

test("fetch preserves request/response while redacting credentials, path, query, headers and body", async () => {
  const response = { status: 202, text: "PRIVATE RESPONSE" };
  const p = preview({ fetchResult: () => Promise.resolve(response) });
  const options = { method: "post", headers: { Authorization: "Bearer SECRET" }, body: "PRIVATE BODY" };
  const url = "https://name:password@api.example/private/customer?token=SECRET#secret";
  assert.equal(await p.context.fetch(url, options), response);
  assert.equal(p.calls[0].fetchArgs[0], url);
  assert.equal(p.calls[0].fetchArgs[1], options);
  assert.deepEqual(p.events()[0], { v: 1, session, kind: "network", transport: "fetch", method: "POST", host: "api.example", status: 202, durationMs: 12 });
  assert.doesNotMatch(JSON.stringify(p.messages), /password|customer|token|SECRET|PRIVATE|Authorization/);
});

test("Request method is captured and opaque/non-HTTP destinations disclose no data", async () => {
  const p = preview();
  await p.context.fetch(new Request("https://api.example/private", { method: "PATCH", body: "secret" }));
  await p.context.fetch("data:text/plain,SECRET");
  await p.context.fetch("/relative?private=SECRET", { method: "CUSTOM-SECRET" });
  assert.equal(p.events()[0].method, "PATCH");
  assert.equal(p.events()[1].host, "");
  assert.equal(p.events()[2].method, "OTHER");
  assert.equal(p.events()[2].host, "demo.example");
  assert.doesNotMatch(JSON.stringify(p.messages), /private|SECRET|CUSTOM/);
});

test("failed fetch remains rejected and reports only status zero", async () => {
  const failure = new Error("sensitive network details");
  const p = preview({ fetchResult: () => Promise.reject(failure) });
  await assert.rejects(p.context.fetch("https://api.example/private"), error => error === failure);
  assert.equal(p.events()[0].status, 0);
  assert.doesNotMatch(JSON.stringify(p.messages), /sensitive|private/);
});

test("XHR metadata redacts open/send arguments and duplicate completion", () => {
  const p = preview();
  const xhr = new p.context.XMLHttpRequest();
  xhr.open("PUT", "https://user:password@api.example/customer?secret=1", true, "private-user", "private-password");
  xhr.send("PRIVATE BODY");
  xhr.listeners.get("loadend")();
  assert.equal(xhr.sendArgs[0], "PRIVATE BODY");
  assert.equal(p.events().length, 1);
  assert.deepEqual(p.events()[0], { v: 1, session, kind: "network", transport: "xhr", method: "PUT", host: "api.example", status: 204, durationMs: 15 });
  assert.doesNotMatch(JSON.stringify(p.messages), /password|customer|secret|PRIVATE|private-user/);
});

test("capture budget is 200; fresh document reset starts an independent budget", () => {
  const first = preview();
  for (let i = 0; i < 250; i++) first.context.console.log("private", i);
  assert.equal(first.events().length, 200);
  assert.equal(first.calls.length, 250, "normal console behaviour continues after the cap");
  vm.runInContext(source, first.context);
  first.context.console.log("duplicate installation");
  assert.equal(first.events().length, 200);
  const reset = preview();
  assert.equal(reset.events().length, 0);
  reset.context.console.info("new document");
  assert.equal(reset.events().length, 1);
  assert.equal(first.events().length, 200, "reset does not alter another session");
});

test("external origins and child frames are not instrumented; local about:blank is", () => {
  for (const config of [{ origin: "https://elsewhere.example" }, { subframe: true }]) {
    const p = preview(config);
    p.context.console.log("private");
    assert.equal(p.messages.length, 0);
  }
  const local = preview({ origin: "null", href: "about:blank", local: true });
  local.context.console.info("synthetic demo");
  assert.equal(local.events().length, 1);
  const navigated = preview({ origin: "https://elsewhere.example", local: true });
  assert.equal(navigated.messages.length, 0);
});

test("emitted primitives stay bounded even for unusual status, method and timing", async () => {
  const p = preview({ fetchResult: () => Promise.resolve({ status: Number.POSITIVE_INFINITY }) });
  let clock = 0;
  p.context.performance.now = () => { clock += 900000; return clock; };
  await p.context.fetch("https://api.example/private", { method: "X".repeat(10000) });
  assert.equal(p.events()[0].method, "OTHER");
  assert.equal(p.events()[0].status, 0);
  assert.equal(p.events()[0].durationMs, 600000);
  assert.deepEqual(Object.keys(p.events()[0]).sort(), ["durationMs", "host", "kind", "method", "session", "status", "transport", "v"].sort());
  p.context.performance.now = () => { throw new Error("private timing failure"); };
  await p.context.fetch("https://api.example/private");
  assert.equal(p.events()[1].durationMs, 0);
  assert.doesNotMatch(JSON.stringify(p.messages), /private|timing failure/);
});
