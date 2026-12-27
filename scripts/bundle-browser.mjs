// Inline the browser modules in the single-file edition. Preserve the app shell.
import {readFileSync,writeFileSync} from 'node:fs';
const base = new URL('../portable/',import.meta.url);
const read = name => readFileSync(new URL(name,base),'utf8').replaceAll('\r\n','\n');
const html = read('Petrable.html');
const modules = ['brief.js','instant.js'];
const body = modules.map(name=>read(name).trimEnd()).join('\n\n');
if (/<\/script/i.test(body)) throw Error('Escape closing script tags in embedded code');
const target = /<script id="browser-modules">[\s\S]*?<\/script>/;
if (!target.test(html)) throw Error('Missing browser modules script');
const out = html.replace(target,()=>'<script id="browser-modules">\n'+body+'\n</script>');
if (process.argv.includes('--check')) {
  if (html !== out) throw Error('Run node scripts/bundle-browser.mjs to update Petrable.html');
} else writeFileSync(new URL('Petrable.html',base),out);
