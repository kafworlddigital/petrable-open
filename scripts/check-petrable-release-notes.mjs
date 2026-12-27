/** Require new dated, scope-labelled Unreleased notes for changed product/validation source. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

function unreleased(text) {
  if (text.length > 64 * 1024) throw new Error('Release notes exceed 64 KiB');
  const match = /^## Unreleased\s*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(text);
  if (!match) throw new Error('Missing Unreleased section');
  return match[1].trim();
}

function entries(text) {
  return [...text.matchAll(/^### ([^\n]+)\n([\s\S]*?)(?=^### |$(?![\s\S]))/gm)]
    .map(match => ({title: match[1].trim(), body: match[2].trim()}));
}

function entryDate(title) {
  const date = title.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4})\b/);
  if (!date) throw new Error('Every changed Unreleased entry needs a real date');
  const parsed = Date.parse(/^\d{4}-/.test(date[1]) ? date[1] + 'T00:00:00Z' : date[1] + ' 00:00:00 UTC');
  if (!Number.isFinite(parsed)) throw new Error('Invalid release-note date');
  if (/^\d{4}-/.test(date[1]) ? new Date(parsed).toISOString().slice(0, 10) !== date[1] :
      new Date(parsed).getUTCDate() !== Number(date[1].split(' ')[0])) throw new Error('Invalid release-note date');
  return parsed;
}

export function checkReleaseNotes({before, after, changedPaths, today = new Date()}) {
  if (!changedPaths.some(name => /^(?:ios\/|backend\/|scripts\/|tests\/|\.github\/workflows\/)/.test(name)))
    return {status: 'not-required', scope: 'no product or validation source change'};
  if (!changedPaths.includes('CHANGELOG.md')) throw new Error('Changed source requires changed CHANGELOG.md');
  const old = unreleased(before), current = unreleased(after);
  if (!current || current === old) throw new Error('Unreleased notes did not change');
  const prior = entries(old), changed = entries(current).filter(entry =>
    !prior.some(previous => previous.title === entry.title && previous.body === entry.body));
  if (!changed.length) throw new Error('Add or update a dated Unreleased entry');
  const midnight = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  for (const entry of changed) {
    const date = entryDate(entry.title);
    if (date > midnight || midnight - date > 7 * 86400000) throw new Error('Changed release-note date must be within the last seven UTC days');
    if (!/^- \S.+/m.test(entry.body) || /\b(?:TODO|TBD|lorem ipsum|coming soon)\b/i.test(entry.body))
      throw new Error('Release notes need concrete changes, without placeholders');
    if (!/\b(?:validation|verification|evidence|unverified|not tested|not verified|pending)\b/i.test(entry.body))
      throw new Error('State the validation scope or remaining unverified work');
  }
  return {status: 'passed', entries: changed.length, scope: 'dated source notes; factual claims still require review'};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2), base = args[args.indexOf('--base') + 1], head = args[args.indexOf('--head') + 1];
    if (!args.includes('--base') || !args.includes('--head') || !/^[0-9a-f]{40,64}$/.test(base) || !/^[0-9a-f]{40,64}$/.test(head))
      throw new Error('Pass exact hexadecimal --base and --head revisions');
    const git = (...values) => execFileSync('git', ['-c', 'core.fsmonitor=false', ...values],
      {encoding: 'utf8', maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe']});
    const result = checkReleaseNotes({before: git('show', base + ':CHANGELOG.md'),
      after: git('show', head + ':CHANGELOG.md'), changedPaths: git('diff', '--name-only', '-z', base, head, '--').split('\0').filter(Boolean)});
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'native_required=' + (result.status === 'passed') + '\n');
    console.log(JSON.stringify(result));
  } catch (error) { console.error(error.message?.startsWith('Command failed') ? 'Unable to read exact release-note revisions' : error.message); process.exitCode = 1; }
}
