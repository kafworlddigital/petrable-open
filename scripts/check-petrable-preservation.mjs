/** Frozen accepted-feature contract. Source guards supplement six real native cases. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const MODEL_KEYS = Object.freeze(['free-smart', 'free-balanced', 'free-fast',
  'gpt-oss-120', 'deepseek-v3', 'nemotron-3.5', 'qwen-3.8', 'llama-3.1-8b']);
export const SKILL_KEYS = Object.freeze(['reverse-engineer', 'debrand', 'clean-room', 're-lab',
  'polish', 'lean', 'a11y', 'add-auth', 'add-ai', 'add-charts', 'add-payments', 'audit',
  'research', 'extract', 'docs', 'pitch', 'json-deck', 'json-video', 'promo', 'react', 'rust',
  'compare', 'tests', 'ml', 'rag']);
export const NATIVE_CASES = Object.freeze(['testExistingModelAndSkillMenusRemainUsable',
  'testReverseEngineeringPresetAndExistingToolbox', 'testArgusGuideSearchPreservesExistingBuilderState',
  'testBundledCheckoutAndIsolatedReset', 'testRealWebKitBridgeCapturesLevelsWithoutContents',
  'testLiveArgusRetainsFixedRequestAndOriginalBuilder']);

// Preserve string literals while removing comments, so commented-out controls cannot pass.
export function uncomment(source) {
  let out = '', quoted = false, escaped = false, line = false, depth = 0;
  for (let i = 0; i < source.length; i++) {
    const c = source[i], next = source[i + 1];
    if (line) { if (c === '\n') { line = false; out += c; } continue; }
    if (depth) {
      if (c === '/' && next === '*') { depth++; i++; }
      else if (c === '*' && next === '/') { depth--; i++; }
      else if (c === '\n') out += c;
      continue;
    }
    if (!quoted && c === '/' && next === '/') { line = true; i++; continue; }
    if (!quoted && c === '/' && next === '*') { depth = 1; i++; continue; }
    out += c;
    if (quoted) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
  }
  return out;
}

function block(source, marker) {
  const start = source.indexOf(marker);
  if (start < 0) throw new Error('Missing accepted surface: ' + marker);
  const open = source.indexOf('{', start);
  let depth = 0, quoted = false, escaped = false;
  for (let i = open; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return source.slice(open, i + 1);
  }
  throw new Error('Unclosed accepted surface: ' + marker);
}

function need(source, fragment, label) {
  if (!source.replace(/\s/g, '').includes(fragment.replace(/\s/g, '')))
    throw new Error('Preservation failed: ' + label);
}

function keys(section) {
  return [...section.matchAll(/^\s*\("([a-z0-9.-]+)",/gm)].map(x => x[1]).sort();
}

function same(actual, expected, label) {
  if (JSON.stringify([...actual].sort()) !== JSON.stringify([...expected].sort()))
    throw new Error('Preservation failed: ' + label);
}

export function checkPreservation(read) {
  const swift = name => uncomment(read('ios/Sources/' + name + '.swift'));
  const pickers = swift('VoiceRecorder');
  same(keys(block(pickers, 'enum FreeModels')), MODEL_KEYS, 'eight original model keys');
  same(keys(block(pickers, 'enum Skills')), SKILL_KEYS, '25 original skill keys');
  const home = swift('HomeView'), top = block(home, 'private var topBar:'),
    composer = block(home, 'private var composerCard:');
  for (const [flag, view] of [['showAddModel', 'AddModelSheet(vm: vm)'],
    ['showBrand', 'BrandSheet(vm: vm)'], ['showRemix', 'RemixSheet(vm: vm)'],
    ['showInbox', 'IdeaInboxSheet(inbox: inbox)']]) {
    need(top, flag + ' = true', flag + ' toolbar action');
    need(home, '.sheet(isPresented: $' + flag + ')', flag + ' sheet binding');
    need(home, view, view + ' destination');
  }
  for (const [fragment, label] of [
    ['withAnimation(drawerSpring) { showDrawer = true }', 'project drawer'],
    ['agentMode.toggle()', 'agent toolbar toggle']]) need(top, fragment, label);
  for (const fragment of ['pasteIntoPrompt()', 'platform = "mobile"', 'platform = "web"',
    'selectedSkills = ["reverse-engineer"]', 'selectedSkills = ["debrand"]',
    'inbox.add(QueuedIdea(text: text, platform: platform, skill: selectedSkillCSV, model: selectedModel, agent: agentMode))',
    'ForEach(FreeModels.options', 'selectedModel = option.key', 'ForEach(vm.providers)',
    'selectedModel = provider.modelKey', 'ForEach(Skills.groups', 'Skills.options.filter',
    'selectedSkills.remove(option.key)', 'selectedSkills.insert(option.key)', 'selectedSkills.removeAll()',
    'VoiceButton(voice: voice)', 'Button(action: submit)',
    '.accessibilityIdentifier("homePlusMenu")', '.accessibilityIdentifier("modelMenu")',
    '.accessibilityIdentifier("skillMenu")']) need(composer, fragment, fragment);
  need(home, 'ToolConnectionsSheet(status: vm.systemStatus)', 'tool connection destination');
  need(block(home, 'private var selectedSkillCSV:'), '.joined(separator: ",")', 'skill chaining');
  need(block(home, 'private func submit()'),
    'vm.create(prompt: text, platform: platform, model: selectedModel, skill: selectedSkillCSV, agent: agentMode)',
    'original generation inputs and handler');
  const workspace = swift('PetrableWorkspace'), tabs = block(workspace, 'private var tabs:');
  for (const [view, tag, identifier] of [['HomeView(vm: projects)', 'build', 'workspace-build'],
    ['DemoToolkitView(', 'demos', 'workspace-demos'], ['InspectorWorkspaceView(', 'inspector', 'workspace-inspector']]) {
    need(tabs, view, 'workspace ' + tag); need(tabs, '.tag(Workspace.' + tag + ')', 'tab ' + tag);
    need(workspace, 'identifier: "' + identifier + '"', identifier);
  }
  need(workspace, 'Button { selection = workspace }', 'actual workspace navigation action');
  const mappings = {
    PetrableWorkspace: ['workspace.navigation'],
    HomeView: ['build.platform', 'build.prompt', 'build.models', 'build.skills', 'build.quick-start',
      'build.agent', 'build.connections', 'build.brand', 'build.providers', 'build.ideas', 'build.remix', 'build.projects'],
    VoiceRecorder: ['build.voice', ...SKILL_KEYS.map(x => 'skill.' + x)],
    ChatView: ['chat.follow-up', 'chat.preview', 'chat.rebuild', 'chat.copy', 'chat.github'],
    DetailsSheet: ['details.files', 'details.history'],
    DemoToolkitView: ['demo.exercises', 'demo.checklist', 'demo.reset', 'demo.metadata', 'demo.references'],
    InspectorWorkspaceView: ['inspector.project', 'inspector.build', 'inspector.source', 'inspector.logs', 'inspector.capture'],
  };
  const knowledge = JSON.parse(read('ios/Sources/Resources/petrable-knowledge.json'));
  same(knowledge.modelKeys, MODEL_KEYS, 'knowledge model mappings');
  const features = new Map(knowledge.features.map(x => [x.id, x]));
  if (features.size !== knowledge.features.length) throw new Error('Duplicate feature mapping');
  for (const [source, ids] of Object.entries(mappings)) for (const id of ids) {
    const feature = features.get(id);
    if (!feature || feature.sourceEvidence !== 'ios/Sources/' + source + '.swift' ||
        !Array.isArray(feature.steps) || !feature.steps.length || !feature.permission || !feature.effect)
      throw new Error('Preservation failed: required manifest mapping ' + id);
  }
  const native = uncomment(read('ios/UITests/OfflineQAToolkitUITest.swift'));
  for (const name of NATIVE_CASES) {
    const body = block(native, 'func ' + name + '()');
    if ((body.match(/\bXCTAssert\w*\s*\(/g) || []).length < 2 || /\bXCTSkip\b/.test(body))
      throw new Error('Preservation failed: meaningful native case ' + name);
  }
  return {models: MODEL_KEYS.length, skills: SKILL_KEYS.length, requiredFeatures: Object.values(mappings).flat().length,
    nativeCasesRequired: NATIVE_CASES.length, scope: 'source contract; native execution is separate'};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const root = path.resolve(process.argv[2] || '.');
    console.log(JSON.stringify(checkPreservation(name => fs.readFileSync(path.join(root, name), 'utf8'))));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
