import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';

const requireBackend = createRequire(new URL('../backend/package.json', import.meta.url));
const ts = requireBackend('typescript');
function load(name, dependencies = {}) {
  const module = {exports: {}};
  const context = vm.createContext({module, exports: module.exports,
    require(name) {
      if (name in dependencies) return dependencies[name];
      throw new Error('Unexpected import: ' + name);
    }});
  const code = fs.readFileSync(new URL('../backend/convex/' + name + '.ts', import.meta.url), 'utf8');
  vm.runInContext(ts.transpile(code, {module: ts.ModuleKind.CommonJS}), context);
  return module.exports;
}
const skills = load('skills');

test('all 25 restored skills resolve to actual instructions, including Quality demos', () => {
  assert.equal(skills.SKILLS.length, 25);
  for (const skill of skills.SKILLS) {
    assert.equal(skills.isKnownSkillList(skill.key), true, skill.key);
    const resolved = skills.resolveSkills(skill.key, '');
    assert.equal(resolved.length, 1, skill.key);
    assert.ok(skills.skillAddenda(resolved, 'web').length > 100, skill.key);
  }
  for (const key of ['reverse-engineer', 'tests', 'ml', 'rag']) {
    assert.ok(skills.SKILLS.some(skill => skill.key === key));
  }
  assert.equal(skills.resolveSkills('reverse-engineer,tests', '').length, 2);
  assert.equal(skills.isKnownSkillList('reverse-engineer,missing-tool'), false);
});

test('the actual create mutation carries selected skills, agent and model into the build', async () => {
  const shape = new Proxy({}, {get: () => () => null});
  const projects = load('projects', {
    'convex/values': {v: shape},
    './_generated/server': new Proxy({}, {get: () => definition => definition}),
    './_generated/api': {internal: {builder: {build: 'build-web', buildMobile: 'build-mobile'}}},
    './models': {isAllowedModel: key => key === 'free-balanced', DEFAULT_MODEL_KEY: 'free-smart'},
    './skills': skills,
  });
  const writes = [], scheduled = [];
  const recent = {filter: () => recent, take: async () => []};
  const ctx = {db: {query: () => recent, insert: async (table, value) => {
    writes.push({table, value}); return 'synthetic-project';
  }}, scheduler: {runAfter: async (...args) => scheduled.push(args)}};
  await projects.create.handler(ctx, {prompt: 'Synthetic Quality demo', platform: 'web', model: 'free-balanced', skill: 'reverse-engineer,tests', agent: true});
  assert.equal(writes[0].value.skill, 'reverse-engineer,tests');
  assert.equal(writes[0].value.agent, true);
  assert.equal(writes[0].value.model, 'free-balanced');
  assert.equal(scheduled[0][1], 'build-web');
  assert.equal(writes[1].table, 'messages');
});

test('brand queries project a valid DTO without Convex system fields', async () => {
  const shape = new Proxy({}, {get: () => () => null});
  const brand = load('brand', {
    'convex/values': {v: shape},
    './_generated/server': new Proxy({}, {get: () => definition => definition}),
    './_generated/api': {internal: {}},
    './tokens': {}, './render': {},
  });
  const doc = {_id: 'synthetic-brand', _creationTime: 1, tokens: 'cobalt', source: 'https://example.invalid', updatedAt: 2};
  for (const query of [brand.get, brand.getInternal]) {
    const result = await query.handler({db: {query: () => ({first: async () => doc})}});
    assert.deepEqual(Object.keys(result).sort(), ['source', 'tokens', 'updatedAt']);
    assert.equal(result.tokens, 'cobalt');
    assert.equal(await query.handler({db: {query: () => ({first: async () => null})}}), null);
  }
});
