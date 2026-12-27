import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {checkLaunchMedia} from '../scripts/check-launch-media.mjs';

const repo = path => readFile(new URL('../' + path, import.meta.url));
const approved = JSON.parse(await repo('media/launch-media.json'));
const video = 'petrable-short.mp4';
const tour = 'petrable-tour.mp4';
const screens = Object.keys(approved.readme);
const watch = `<video poster="cover.png" src="${video}?v=fixture"></video>
<footer><a href="./ai/">Build with AI</a></footer>
${screens.map(name => '<img src="' + name.slice(6) + '">').join('')}
<script>const tour = new URLSearchParams(location.search).has('tour');
if (tour) document.querySelector('video').src='${tour}?v=fixture';</script>`;

function check(html, manifest = approved) {
  return checkLaunchMedia(manifest, repo, async ref => {
    if (ref.startsWith('watch.html')) return Buffer.from(html);
    const name = ref.split('?')[0];
    if (name === 'cover.png' || name.endsWith('.mp4')) return Buffer.from(name);
    return repo('media/' + name);
  });
}

// Use the actual README and gallery PNGs. The mock player keeps offline tests small.
const sample = structuredClone(approved);
for (const name of ['cover.png', video, tour]) {
  sample.pages[name] = createHash('sha256').update(name).digest('hex');
}

test('the README and both gallery routes use the approved Browser AI screenshots', async () => {
  assert.deepEqual(await check(watch, sample), {
    readmeImages: screens.length, pagesImages: screens.length + 1, films: 2
  });
});
test('a film pointing back to Instant build fails the release check', async () => {
  await assert.rejects(check(watch.replace('./ai/', './')), /footer link/);
});
test('a stale gallery link or an older tour fails the release check', async () => {
  await assert.rejects(check(watch + '<a href="bakery.png">Older demo</a>', sample), /unapproved media/);
  const stale = structuredClone(sample);
  stale.pages[tour] = stale.pages[video];
  await assert.rejects(check(watch, stale), /SHA-256 mismatch/);
});

test('the storefront credits upstream before the first screenshot and links the native build guide', async () => {
  const readme = (await repo('README.md')).toString();
  const guide = (await repo('DEVELOPMENT.md')).toString();
  const intro = readme.split('[![')[0];
  assert.match(intro, /\[Rilable\]\(https:\/\/github\.com\/rbrown101010\/rilable\)/);
  assert.match(intro, /Riley Brown/);
  assert.match(readme, /\(DEVELOPMENT\.md#apple-projects\)/);
  assert.match(guide, /^## Apple projects$/m);
  assert.match(readme, /^## Mac and iPhone$/m);
});
