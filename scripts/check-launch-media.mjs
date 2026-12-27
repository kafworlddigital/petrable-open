// Optional release check. Requires Node 24+, no credentials or packages.
// node scripts/check-launch-media.mjs approved.json [--pages ./pages] [--live-readme]
// Omit --pages to check live Pages. --live-readme reads public main instead of this checkout.
// After reviewing the captures and films, supply their SHA-256 digests in a local file:
// {"readme":{"media/...png":"..."},"pages":{"...png":"...","petrable-short.mp4":"...","petrable-tour.mp4":"..."}}
// This checks the static markup and published bytes. Review the footage and test playback separately.
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';

const site = 'https://kafworlddigital.github.io/petrable-open/';
const source = 'https://raw.githubusercontent.com/kafworlddigital/petrable-open/main/';
const trailer = 'petrable-short.mp4', tour = 'petrable-tour.mp4';

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function reader(base) {
  return async name => {
    if (typeof base === 'string') return readFile(resolve(base, name.split('?')[0]));
    const url = new URL(name, base);
    const response = await fetch(url, {redirect: 'error', signal: AbortSignal.timeout(90000)});
    check(response.status === 200, url + ' returned HTTP ' + response.status);
    return response.bytes();
  };
}

async function verifyAssets(label, approved, references, read) {
  check(approved && typeof approved === 'object' && !Array.isArray(approved), 'Missing manifest map for ' + label);
  const paths = new Set();
  for (const ref of new Set(references)) {
    const name = ref.split('?')[0];
    check(/^(?:media\/)?[\w.-]+\.(?:png|jpe?g|webp|mp4)$/i.test(name) && Object.hasOwn(approved, name),
      label + ' references unapproved media ' + ref);
    check(/^[\da-f]{64}$/i.test(approved[name]), 'Missing or invalid SHA-256 for ' + label + ' ' + name);
    const hash = createHash('sha256').update(await read(ref)).digest('hex');
    check(hash === approved[name].toLowerCase(), label + ' ' + ref + ' SHA-256 mismatch, received ' + hash);
    paths.add(name);
  }
  for (const name of Object.keys(approved)) check(paths.has(name), label + ' no longer references ' + name);
  return paths.size;
}

function readmeAssets(markdown) {
  const content = markdown.replace(/<!--[\s\S]*?-->|^~~~[\s\S]*?^~~~|^\x60{3}[\s\S]*?^\x60{3}/gm, '');
  // Include links wrapping a screenshot as well as plain Markdown and HTML links.
  const links = [...content.matchAll(/(?<!!)\[(?:!\[[^\]]*\]\([^)]+\)|[^\]]*)\]\(([^)\s]+)\)|<a\b[^>]*?\shref=["']([^"']+)["']/gi)]
    .map(match => match[1] || match[2]);
  check(links[0] === site + 'ai/', 'First README link must open ' + site + 'ai/');
  const watch = links.filter(link => link.startsWith(site + 'watch.html'))
    .map(link => new URL(link.replaceAll('&amp;', '&')))
    .filter(url => !url.hash && url.origin + url.pathname === site + 'watch.html' &&
      [...url.searchParams.keys()].every(key => key === 'tour' || key === 'v'));
  const routes = [false, true].map(isTour => {
    const target = watch.find(url => url.searchParams.has('tour') === isTour);
    check(target, 'README needs a link to watch.html' + (isTour ? '?tour' : ''));
    return 'watch.html' + target.search;
  });
  const images = [...content.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)|<img\b[^>]*?\ssrc=["']([^"']+)["']/gi)]
    .map(match => match[1] || match[2]);
  check(images.length > 0, 'No README screenshots found');
  const screenshots = [...images, ...links.filter(link => /^(?:\.\/)?media\//.test(link))];
  return {routes, screenshots: screenshots.map(name => name.replace(/^\.\//, ''))};
}

function watchAssets(html) {
  const content = html.replace(/<!--[\s\S]*?-->/g, '');
  const build = content.match(/<footer\b[^>]*>[\s\S]*?<a\b[^>]*?\shref=["']([^"']+)["']/i);
  check(build?.[1] === './ai/', 'First watch.html footer link must open ./ai/');
  const images = [...content.matchAll(/<img\b[^>]*?\ssrc=["']([^"']+)["']/gi)].map(match => match[1]);
  check(images.length > 0, 'No watch.html screenshots found');
  const imageLinks = [...content.matchAll(/<a\b[^>]*?\shref=["']([^"']+)["']/gi)]
    .map(match => match[1]).filter(link => /\.(?:png|jpe?g|webp)(?:\?|$)/i.test(link));
  const poster = content.match(/<video\b[^>]*?\sposter=["']([^"']+)["']/i)?.[1];
  check(poster, 'Missing watch.html poster');
  const short = content.match(/<video\b[^>]*?\ssrc=["']([^"']+)["']/i)?.[1];
  check(short?.replace(/^\.\//, '').split('?')[0] === trailer, 'Wrong default film on watch.html');
  // Match the inline tour switch without evaluating any code from the public page.
  const long = content.match(/if\s*\(\s*tour\s*\)[^;]*?\.src\s*=[^;]*?["']((?:\.\/)?petrable-tour\.mp4(?:\?[^"']*)?)["']/)?.[1];
  check(long && /\.has\(\s*["']tour["']\s*\)/.test(content), 'Missing watch.html tour switch for ' + tour);
  return [...images, ...imageLinks, poster, short, long].map(name => name.replace(/^\.\//, ''));
}

export async function checkLaunchMedia(manifest, repo, pages) {
  const decode = new TextDecoder();
  const {screenshots, routes} = readmeAssets(decode.decode(await repo('README.md')));
  const assets = [];
  for (const route of routes) assets.push(...watchAssets(decode.decode(await pages(route))));
  const readme = await verifyAssets('README', manifest.readme, screenshots, repo);
  const published = await verifyAssets('Pages', manifest.pages, assets, pages);
  check(manifest.pages[trailer].toLowerCase() !== manifest.pages[tour].toLowerCase(), 'Both films are identical');
  return {readmeImages: readme, pagesImages: published - 2, films: 2};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const {values, positionals} = parseArgs({allowPositionals: true,
      options: {pages: {type: 'string'}, 'live-readme': {type: 'boolean'}}});
    check(positionals.length === 1, 'Usage: node scripts/check-launch-media.mjs approved.json [--pages ./pages] [--live-readme]');
    const manifest = JSON.parse((await readFile(positionals[0], 'utf8')).replace(/^\uFEFF/, ''));
    const repo = values['live-readme'] ? new URL(source) : resolve(import.meta.dirname, '..');
    const pages = values.pages ? resolve(values.pages) : new URL(site);
    const verified = await checkLaunchMedia(manifest, reader(repo), reader(pages));
    console.log(JSON.stringify({readme: String(repo), pages: String(pages), ...verified}));
  } catch (error) {
    console.error(error.message, error.cause?.message || '');
    process.exitCode = 1;
  }
}
