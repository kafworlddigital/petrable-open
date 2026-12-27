import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const knowledge = JSON.parse(read('ios/Sources/Resources/petrable-knowledge.json'));
const pickers = read('ios/Sources/VoiceRecorder.swift');

test('the host guide maps every real model and skill key in the current pickers', () => {
  const modelSection = pickers.slice(pickers.indexOf('enum FreeModels'), pickers.indexOf('enum Skills'));
  const skillSection = pickers.slice(pickers.indexOf('enum Skills'));
  const keys = section => [...section.matchAll(/^\s*\("([a-z0-9.-]+)",/gm)].map(match => match[1]);
  const modelKeys = keys(modelSection);
  const skillKeys = keys(skillSection);
  assert.equal(modelKeys.length, 8, 'Read actual model picker definitions');
  assert.equal(skillKeys.length, 25, 'Read actual skill picker definitions');
  assert.deepEqual([...knowledge.modelKeys].sort(), modelKeys.sort());
  assert.deepEqual(knowledge.features.filter(x => x.id.startsWith('skill.')).map(x => x.id.slice(6)).sort(), skillKeys.sort());
});

test('the bundled host knowledge contains relative evidence only and no invented runtime approval', () => {
  assert.ok(knowledge.features.length > 25);
  for (const feature of knowledge.features) {
    assert.equal(feature.runtimeVerified, false, feature.id);
    assert.ok(feature.steps.length > 0 && feature.permission && feature.effect, feature.id);
    assert.match(feature.sourceEvidence, /^(ios\/Sources|backend\/convex)\/[A-Za-z0-9_.-]+$/);
    assert.ok(fs.existsSync(new URL('../' + feature.sourceEvidence, import.meta.url)), feature.id);
  }
  assert.doesNotMatch(JSON.stringify(knowledge), /\/Users\/|\/Volumes\/|api[_-]?key|bearer\s|localhost|127\.0\.0\.1/i);
});

test('adding the guide retains every existing workspace and the existing model and skill menus', () => {
  const workspace = read('ios/Sources/PetrableWorkspace.swift');
  for (const name of ['HomeView', 'DemoToolkitView', 'InspectorWorkspaceView']) assert.ok(workspace.includes(name));
  const home = read('ios/Sources/HomeView.swift');
  for (const id of ['modelMenu', 'skillMenu', 'homePlusMenu', 'toolboxMenu']) assert.ok(home.includes('"' + id + '"'));
  for (const sheet of ['AddModelSheet', 'BrandSheet', 'RemixSheet', 'IdeaInboxSheet']) assert.ok(home.includes(sheet));
  assert.ok(home.includes('ArgusGuideView()'));
});
