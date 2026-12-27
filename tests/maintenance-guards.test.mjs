import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {MODEL_KEYS, SKILL_KEYS, checkPreservation} from '../scripts/check-petrable-preservation.mjs';
import {checkReleaseNotes} from '../scripts/check-petrable-release-notes.mjs';

const read = name => fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const modified = patches => name => name in patches ? patches[name](read(name)) : read(name);
const picker = 'ios/Sources/VoiceRecorder.swift', home = 'ios/Sources/HomeView.swift';
const manifest = 'ios/Sources/Resources/petrable-knowledge.json';

test('accepted original registries, real control callbacks and all 56 source mappings remain', () => {
  const result = checkPreservation(read);
  assert.equal(result.models, 8); assert.equal(result.skills, 25);
  assert.equal(result.requiredFeatures, 56); assert.equal(result.nativeCasesRequired, 6);
});

test('coordinated model replacement cannot evade preservation by changing both picker and guide', () => {
  assert.throws(() => checkPreservation(modified({
    [picker]: source => source.replaceAll('free-smart', 'different-smart'),
    [manifest]: source => source.replaceAll('free-smart', 'different-smart'),
  })), /eight original model keys/);
});

test('25 different skills cannot masquerade as the accepted original 25', () => {
  assert.throws(() => checkPreservation(modified({
    [picker]: source => source.replaceAll('"rag"', '"replacement"'),
    [manifest]: source => source.replaceAll('skill.rag', 'skill.replacement'),
  })), /25 original skill keys/);
});

test('retaining labels while disabling original toolbar actions fails', () => {
  assert.throws(() => checkPreservation(modified({
    [home]: source => source.replaceAll('showRemix = true', 'showRemix = false'),
  })), /toolbar action/);
});

test('commented-out skill chaining callback is a real feature removal', () => {
  assert.throws(() => checkPreservation(modified({
    [home]: source => source.replace('selectedSkills.insert(option.key)', '// selectedSkills.insert(option.key)'),
  })), /selectedSkills.insert/);
});

test('original selected model, skills and agent must reach the generation handler', () => {
  assert.throws(() => checkPreservation(modified({
    [home]: source => source.replace(
      'vm.create(prompt: text, platform: platform, model: selectedModel, skill: selectedSkillCSV, agent: agentMode)',
      'vm.create(prompt: text, platform: platform, model: selectedModel, skill: nil, agent: false)'),
  })), /original generation inputs/);
});

test('Inspector must retain an independently selectable workspace', () => {
  assert.throws(() => checkPreservation(modified({
    'ios/Sources/PetrableWorkspace.swift': source => source.replace('.tag(Workspace.inspector)', '.tag(Workspace.build)'),
  })), /tab inspector/);
});

test('a syntactically valid but incorrect feature-to-source mapping fails', () => {
  assert.throws(() => checkPreservation(modified({[manifest]: source => {
    const value = JSON.parse(source);
    value.features.find(feature => feature.id === 'build.remix').sourceEvidence = 'ios/Sources/ChatView.swift';
    return JSON.stringify(value);
  }})), /required manifest mapping build.remix/);
});

test('removing an original native preservation case fails before an Apple runner starts', () => {
  assert.throws(() => checkPreservation(modified({
    'ios/UITests/OfflineQAToolkitUITest.swift': source => source.replace(
      'func testExistingModelAndSkillMenusRemainUsable()', 'func removedPreservationCase()'),
  })), /testExistingModelAndSkillMenusRemainUsable/);
});

const requireBackend = createRequire(new URL('../backend/package.json', import.meta.url));
const ts = requireBackend('typescript');
function backend(name) {
  const module = {exports: {}};
  const context = vm.createContext({module, exports: module.exports, require(id) { throw new Error('Unexpected import: ' + id); }});
  const code = ts.transpileModule(read('backend/convex/' + name + '.ts'),
    {compilerOptions: {module: ts.ModuleKind.CommonJS}}).outputText;
  vm.runInContext(code, context, {timeout: 1000});
  return module.exports;
}

test('each original model key still resolves through the actual backend model router', () => {
  const models = backend('models');
  const tiers = ['smart', 'balanced', 'fast', 'smart', 'smart', 'balanced', 'balanced', 'fast'];
  const providers = [undefined, undefined, undefined, 'groq', 'github', 'nvidia', 'cerebras', 'cloudflare'];
  MODEL_KEYS.forEach((key, index) => {
    assert.equal(models.isAllowedModel(key), true, key);
    assert.equal(models.resolveModel(key), tiers[index], key);
    assert.equal(models.preferredProvider(key), providers[index], key);
  });
  assert.equal(models.isAllowedModel('custom:Synthetic owned model'), true);
  assert.equal(models.isAllowedModel('removed-or-invented-model'), false);
});

test('all original skill IDs still produce real distinct additive instructions on both platforms', () => {
  const skills = backend('skills');
  assert.deepEqual(Array.from(skills.SKILLS, skill => skill.key).sort(), [...SKILL_KEYS].sort());
  for (const platform of ['web', 'mobile']) {
    const instructions = SKILL_KEYS.map(key => {
      assert.equal(skills.isKnownSkillList(key), true, key);
      const resolved = skills.resolveSkills(key, '');
      assert.equal(resolved.length, 1, key);
      const text = skills.skillAddenda(resolved, platform);
      assert.ok(text.length > 100, key);
      return text;
    });
    assert.equal(new Set(instructions).size, 25, 'No duplicate placeholder skill implementation');
  }
});

const before = '# Notes\n\n## Unreleased\n\n### Existing — 20 October 2026\n\n- Existing source; validation pending.\n';
const added = (date = '21 October 2026', detail = 'Added the isolated client. Validation uses synthetic transport; real provider acceptance remains unverified.') =>
  before.replace('## Unreleased\n', '## Unreleased\n\n### New client — ' + date + '\n\n- ' + detail + '\n');
const notes = (after, paths = ['ios/Sources/ArgusLiveClient.swift', 'CHANGELOG.md']) =>
  checkReleaseNotes({before, after, changedPaths: paths, today: new Date('2026-10-21T12:00:00Z')});

test('new British or ISO dated source notes pass while accurately labelled as unverified', () => {
  assert.equal(notes(added()).status, 'passed');
  assert.equal(notes(added('2026-10-21')).status, 'passed');
});

test('source changes cannot reuse unchanged historical Unreleased notes', () => {
  assert.throws(() => notes(before), /did not change/);
  assert.throws(() => notes(added(), ['ios/Sources/ArgusLiveClient.swift']), /requires changed CHANGELOG/);
});

test('future, stale, impossible and absent dates do not pass the release gate', () => {
  for (const date of ['22 October 2026', '1 January 2026', '2026-02-31', 'No date'])
    assert.throws(() => notes(added(date)), /date/);
});

test('placeholders and unqualified claims are not useful source release notes', () => {
  assert.throws(() => notes(added('21 October 2026', 'TODO: validation pending.')), /placeholders/);
  assert.throws(() => notes(added('21 October 2026', 'Everything works perfectly.')), /validation scope/);
});

test('documentation-only edits do not consume an automatic Apple runner', () => {
  assert.equal(notes(before, ['docs/README.md']).status, 'not-required');
});
