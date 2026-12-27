import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';

const requireBackend = createRequire(new URL('../backend/package.json', import.meta.url));
const ts = requireBackend('typescript');
const builder = fs.readFileSync(new URL('../backend/convex/builder.ts', import.meta.url), 'utf8');
const source = builder.match(/async function waitForPreview\([\s\S]*?\r?\n}\r?\n/)[0];

function readiness(fetch) {
  let now = 0;
  const context = vm.createContext({fetch, AbortSignal, Date: {now: () => now}, sleep: async ms => {now += ms;}});
  vm.runInContext(ts.transpile(source + '\nglobalThis.check = waitForPreview;'), context);
  return context.check;
}

test('preview readiness resolves only after a successful observed response', async () => {
  let attempts = 0;
  const check = readiness(async () => ({ok: ++attempts === 2}));
  await check('https://synthetic.invalid', 5000);
  assert.equal(attempts, 2);
});

test('an unreachable preview fails instead of silently becoming live', async () => {
  const check = readiness(async () => {throw new Error('synthetic offline');});
  await assert.rejects(check('https://synthetic.invalid', 4000), /readiness deadline/);
});

test('HTTP errors also fail readiness after the deadline', async () => {
  const check = readiness(async () => ({ok: false}));
  await assert.rejects(check('https://synthetic.invalid', 4000), /readiness deadline/);
});

test('the actual chat mutation refuses to edit projects queued or building on the Mac', async () => {
  const code = fs.readFileSync(new URL('../backend/convex/messages.ts', import.meta.url), 'utf8');
  const module = {exports: {}};
  const shape = new Proxy({}, {get: () => () => null});
  const context = vm.createContext({module, exports: module.exports,
    require(name) {
      if (name === 'convex/values') return {v: shape};
      if (name.endsWith('/server')) return new Proxy({}, {get: () => definition => definition});
      if (name.endsWith('/api')) return {internal: {builder: {editMobile: 'editMobile'}}};
      if (name === './models') return {isAllowedModel: () => true};
      throw new Error('Unexpected import: ' + name);
    }});
  vm.runInContext(ts.transpile(code, {module: ts.ModuleKind.CommonJS}), context);
  for (const status of ['mac_queued','mac_building']) {
    let writes = 0;
    const ctx = {db: {get: async () => ({status, platform: 'mobile'}),
      patch: async () => {writes++;}, insert: async () => {writes++;}}};
    await assert.rejects(module.exports.send.handler(ctx, {projectId: 'synthetic', content: 'Change the colour'}), /still working/);
    assert.equal(writes, 0);
  }
});
