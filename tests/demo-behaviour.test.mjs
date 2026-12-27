import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function exercise(id) {
  const folder = process.env.PETRABLE_DEMO_FIXTURES;
  assert.ok(folder, 'Swift must emit the real app fixtures first');
  const html = fs.readFileSync(path.join(folder, id + '.html'), 'utf8');
  const nodes = new Map();
  const events = [];
  const document = {getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, {checked: id === 'failure', disabled: false, textContent: '', style: {},
      attributes: {}, setAttribute(name, value) {this.attributes[name] = value;}});
    return nodes.get(id);
  }};
  const context = vm.createContext({document, console: Object.fromEntries(['info','warn','error'].map(level => [level, () => events.push(level)])),
    setTimeout(callback) { callback(); }, Promise, Math});
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length);
  scripts.forEach(([,code]) => vm.runInContext(code, context, {timeout: 500}));
  return {document, nodes, events, html};
}

test('checkout reproduces the seeded defect and corrected result from actual bundled HTML', () => {
  const {document: d, events} = exercise('checkout');
  d.getElementById('apply').onclick();
  assert.equal(d.getElementById('result').textContent, 'Total: £60.00');
  d.getElementById('corrected').checked = true;
  d.getElementById('apply').onclick();
  assert.equal(d.getElementById('result').textContent, 'Total: £80.00');
  assert.deepEqual(events, ['warn', 'info']);
});

test('accessibility exercise computes actual contrast and adds an accessible name', () => {
  const {document: d} = exercise('accessibility');
  d.getElementById('measure').onclick();
  assert.match(d.getElementById('result').textContent, /below target/);
  assert.ok(parseFloat(d.getElementById('result').textContent) < 4.5);
  d.getElementById('accessible').checked = true;
  d.getElementById('accessible').onchange();
  d.getElementById('measure').onclick();
  assert.ok(parseFloat(d.getElementById('result').textContent) > 4.5);
  assert.equal(d.getElementById('icon').attributes['aria-label'], 'Open appointment details');
});

test('recovery exercise exposes an error and succeeds on retry without a real API', async () => {
  const {document: d, events} = exercise('recovery');
  await d.getElementById('load').onclick();
  assert.match(d.getElementById('result').textContent, /Simulated service unavailable/);
  assert.equal(d.getElementById('load').disabled, false);
  assert.equal(d.getElementById('load').textContent, 'Retry');
  d.getElementById('failure').checked = false;
  await d.getElementById('load').onclick();
  assert.equal(d.getElementById('result').textContent, 'Loaded: Sample record 001');
  assert.deepEqual(events, ['error', 'info']);
});

test('a fresh exercise has fresh state rather than inheriting the prior demonstration', () => {
  const first = exercise('checkout');
  first.document.getElementById('corrected').checked = true;
  const second = exercise('checkout');
  assert.equal(second.document.getElementById('corrected').checked, false);
  for (const id of ['checkout','accessibility','recovery']) {
    const {html} = exercise(id);
    assert.ok(html.includes("connect-src 'none'"));
    assert.ok(!html.includes('https://'));
  }
});
