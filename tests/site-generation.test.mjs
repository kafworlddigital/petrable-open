import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";

const requireBackend = createRequire(new URL("../backend/package.json", import.meta.url));
const ts = requireBackend("typescript");
function compile(name) {
  const source = readFileSync(new URL(`../backend/convex/${name}.ts`, import.meta.url), "utf8");
  return new vm.Script(ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }));
}
function load(script, context = {}) {
  const exports = {};
  script.runInNewContext({ exports, ...context });
  return exports;
}

const web = load(compile("webGeneration"));
const page = body => `<!DOCTYPE html><html lang="en"><head></head><body>${body}</body></html>`;
const index = page("<h1>Welcome</h1>");
const file = (path, content) => `===FILE: ${path}===\n${content}\n===END FILE===`;
const fence = html => "```html\n" + html + "\n```";

test("a free model may send raw or fenced HTML, or CRLF files with fenced content", () => {
  for (const text of [index, fence(index), fence(index).replaceAll("\n", "\r\n")]) {
    assert.equal(web.unwrapSiteHtml(text), index);
    assert.equal(web.parseWebFiles("APP_NAME: Sample\n" + text)[0].content, index);
  }
  const html = page('<script src="./js/app.js?v=5"></script><link href="/site.css" rel="stylesheet">');
  const raw = [file("index.html", fence(html)), file("js/app.js", "start()"), file("site.css", "body{}")].join("\r\n");
  const result = web.parseWebFiles(raw.replace(/\r?\n/g, "\r\n"));
  assert.equal(result.length, 3);
  assert.equal(result[0].content, html);
  assert.equal(result[1].content, "start()");
});

test("broken edits cannot drop dependencies or leave partially parsed files", () => {
  const first = file("index.html", index);
  for (const raw of [
    "I cannot provide HTML", index.slice(0, -5), page(" "), index + index,
    file("app.js", "start()"), first + "\n" + first,
    first + "\n===FILE: app.js===\nstart(", first + "\n===END FILE===",
    file("index.html", page('<script src="app.js"></script>')),
    page("<link rel=STYLESHEET href=missing.css>"), page("<script>start()"),
    page("<style>body{color:red}"), page('<script src=""></script>'),
    first + "\n===FILE: site.css",
  ]) assert.throws(() => web.parseWebFiles(raw), /html|script|file/i);
});

test("self-contained mode rejects external JavaScript and CSS, hosted mode accepts a CDN", () => {
  for (const tag of ['<script src="https://cdn.invalid/a.js"></script>', '<link rel="stylesheet" href="//cdn.invalid/a.css">']) {
    assert.throws(() => web.unwrapSiteHtml(page(tag)), /inline/);
    assert.equal(web.parseWebFiles(page(tag))[0].path, "index.html");
  }
});

test("invalid relative paths never reach a directory command or overwrite another file", () => {
  for (const name of ["../file", "/root/file", "two words/x", "dir\\file", "a/../x", "a!/b", "x/./file", "./index.html", "a//b"]) {
    assert.throws(() => web.parseWebFiles(file("index.html", index) + "\n" + file(name, "value")), /path/);
  }
});

// Exercise the real handlers, replacing only integrations. No sandbox, keys,
// network requests, real timers, or shell processes are needed.
const builder = compile("builder");
const validators = new Proxy({}, { get: () => () => null });
const functions = new Proxy({}, { get: () => spec => spec });
const internal = new Proxy({}, { get: (_, module) => new Proxy({}, {
  get: (_, name) => module + "." + name,
}) });
const imports = {
  "convex/values": { v: validators }, "./_generated/server": functions, "./_generated/api": { internal },
  "node:crypto": { randomUUID: () => "sample" }, jszip: {}, "./iosTemplate": {}, "./tokens": {}, "./render": {},
  "./webGeneration": web, "./skills": { resolveSkills: () => [], skillAddenda: () => "" },
  "./models": { resolveModel: () => "fast", preferredProvider: () => undefined },
};
const old = page("Old version");
const preview = "https://preview.invalid/";
function fixture({ output = [index], stale = false, failedUpload = false, fresh = false, unreachable = false,
    platform = "web", status = "live" } = {}) {
  const project = { _id: "site", name: "My Site", emoji: "🌊", status, platform, prompt: "site",
    version: fresh ? 0 : 2, sandboxId: fresh ? undefined : "box", previewUrl: fresh ? undefined : preview,
    agent: output.length > 1 };
  const events = [], saves = [], updates = [], commands = [];
  const queries = { "projects.getInternal": project, "brand.getInternal": null, "providers.listInternal": [],
    "files.getAll": [{ path: "index.html", content: old }], "messages.recent": [{ role: "user", content: "Welcome" }] };
  const ctx = {
    runQuery: async name => queries[name],
    runMutation: async (name, data) => {
      events.push(name);
      if (name === "files.saveAll") saves.push(data);
      if (name === "projects.update") updates.push(data);
    },
  };
  const model = { async callFreeModel(system, prompt, tier, prefer, custom, validate) {
    const answer = output.shift();
    validate(answer);
    return answer;
  }};
  let now = 0, activated = false;
  const actions = load(builder, {
    process: { env: { DAYTONA_API_KEY: "synthetic" } }, AbortSignal, FormData, Blob,
    require: name => name === "./freeAi" ? model : imports[name],
    Date: { now: () => now }, setTimeout: (fn, ms) => { now += ms; fn(); },
    async fetch(url, options) {
      if (url === preview) {
        events.push("preview");
        return new Response(unreachable ? "Service loading" : activated && !stale ? index : old);
      }
      if (url.endsWith("/preview-url")) return Response.json({ url: preview });
      if (url.endsWith("/toolbox-proxy-url")) return Response.json({ url: "https://toolbox.invalid" });
      if (url.endsWith("/process/execute")) {
        const { command } = JSON.parse(options.body);
        commands.push(command);
        if (command.includes("mv -T /home/daytona/.petrable-sample /home/daytona/app")) activated = true;
        if (command.includes("mv -T /home/daytona/.petrable-sample-previous /home/daytona/app")) activated = false;
        return Response.json({ result: "200", exitCode: 0 });
      }
      if (url.includes("/files/upload-v2?")) {
        events.push("upload");
        return new Response("", { status: failedUpload ? 500 : 200 });
      }
      if (url.endsWith("/sandbox") || url.endsWith("/sandbox/box")) return Response.json({ id: "box", state: "started" });
      throw new Error("Unexpected URL in test fixture");
    },
  });
  return { events, saves, updates, commands, run: name => actions[name].handler(ctx,
    { projectId: "site", targetId: "site", sourceId: "other", instruction: "Add the title" }) };
}

for (const operation of ["build", "edit", "remix"]) {
  test(operation + " verifies the actual HTML before saving a single revision", async () => {
    const f = fixture({ output: [fence(index)] });
    await f.run(operation);
    assert.equal(f.saves.length, 1);
    assert.ok(f.events.indexOf("preview") > f.events.indexOf("upload"));
    assert.ok(f.events.indexOf("files.saveAll") > f.events.indexOf("preview"));
    assert.equal(f.saves[0].files[0].content, index);
    assert.equal(f.saves[0].webPreview.version, 3);
    assert.equal(f.saves[0].webPreview.name, "My Site");
    assert.equal(f.saves[0].webPreview.emoji, "🌊");
  });

  test(operation + " rolls back a stale 200 response and keeps the last verified version", async () => {
    const f = fixture({ stale: true });
    await f.run(operation);
    assert.equal(f.saves.length, 0);
    assert.equal(f.updates.at(-1).status, "live");
    assert.match(f.updates.at(-1).error, /readiness deadline/);
    assert.match(f.commands.at(-1), /mv -T .*sample-previous .*daytona\/app/);
  });
}

test("a partial upload leaves the working directory and saved files untouched", async () => {
  const f = fixture({ failedUpload: true });
  await f.run("edit");
  assert.equal(f.saves.length, 0);
  assert.match(f.updates.at(-1).error, /Upload/);
  assert.ok(!f.commands.some(cmd => cmd.includes("mv -T /home/daytona/.petrable-sample /home/daytona/app")));
});

test("a failed preview with no reachable previous site never reports Live", async () => {
  const f = fixture({ unreachable: true });
  await f.run("edit");
  assert.equal(f.saves.length, 0);
  assert.equal(f.updates.at(-1).status, "error");
});

test("a bad review keeps the first website and a first hosting failure leaves it exportable", async () => {
  const f = fixture({ fresh: true, failedUpload: true, output: [index, "<html>incomplete"] });
  await f.run("build");
  assert.equal(f.saves.length, 1);
  assert.equal(f.saves[0].files[0].content, index);
  assert.equal(f.saves[0].webPreview, undefined);
  assert.equal(f.updates.at(-1).status, "error");
});

test("the snapshot mutation cannot publish an older edit over a newer preview", async () => {
  const { saveAll } = load(compile("files"), { require: name => imports[name] });
  const db = { get: async () => ({ version: 5 }) };
  await assert.rejects(saveAll.handler({ db }, { projectId: "site", files: [], webPreview: { version: 5 } }), /changed/);
});

test("remixing cannot replace a mobile project or interrupt a build", async () => {
  for (const fixtureOptions of [{ platform: "mobile" }, { status: "uploading" }]) {
    const f = fixture(fixtureOptions);
    await assert.rejects(f.run("remix"), /website|current build/);
    assert.deepEqual(f.events, []);
  }
});

test("a successful preview saves metadata and the corresponding file snapshot together", async () => {
  const { saveAll } = load(compile("files"), { require: name => imports[name] });
  const files = [{ path: "index.html", content: index }];
  const webPreview = { name: "Updated", emoji: "🌊", sandboxId: "box", previewUrl: preview, version: 3 };
  const writes = [];
  const db = {
    get: async () => ({ version: 2 }), query() { return this; }, withIndex() { return this; },
    order() { return this; }, first: async () => ({ version: 2 }), collect: async () => [],
    patch: async (id, change) => writes.push([id, change]),
    insert: async (table, value) => writes.push([table, value]),
  };
  await saveAll.handler({ db }, { projectId: "site", files, webPreview });
  assert.deepEqual(writes.map(([id]) => id), ["site", "files", "versions"]);
  assert.equal(writes[0][1].status, "live");
  assert.equal(writes[0][1].version, writes[2][1].version);
  assert.equal(writes[2][1].files, files);
});
