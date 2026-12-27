// Build the optional network-enabled edition separately from the offline file.
import {copyFileSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
const portable=fileURLToPath(new URL('../portable/',import.meta.url));
const source=join(portable,'ai');
const vendor=join(source,'node_modules/@wllama');
if(!process.argv[2]) throw Error('Supply a separate output directory, e.g. dist/ai');
const dest=resolve(process.argv[2]);
if(dest===source||dest===portable) throw Error('Keep the generated site outside the source directories.');
mkdirSync(dest,{recursive:true});
const file=p=>readFileSync(p,'utf8');
const shell=file(join(portable,'Petrable.html'));
const replace=(src,a,b)=>{
  if(!src.includes(a)) throw Error('The workspace changed. Check the AI integration for '+a);
  return src.replace(a,()=>b);
};
let html=replace(shell,"script-src 'unsafe-inline'; style-src","script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src");
html=replace(html,"connect-src 'self';","connect-src 'self' https://huggingface.co https://*.cdn.hf.co https://*.xethub.hf.co;");
html=replace(html,'<title>Petrable · Website builder</title>','<title>Petrable · Browser AI</title>');
// Keep the saved app inside the AI edition, even when hosted below a project path.
html=replace(html,"img-src data:; frame-src","manifest-src 'self'; img-src 'self' data:; frame-src");
html=replace(html,'<link rel="icon" href="data:,">',`<meta name="description" content="Build a website with AI in your browser and save the HTML.">
<meta name="theme-color" content="#9ccbff">
<meta name="apple-mobile-web-app-title" content="Petrable">
<link rel="manifest" href="./app.webmanifest">
<link rel="apple-touch-icon" sizes="180x180" href="./petrable-180.png">
<link rel="icon" type="image/png" sizes="192x192" href="./petrable-192.png">`);
html=replace(html,'</style>',`
#aiInfo{font-size:13px;color:var(--secondary);padding:4px 3px 12px;display:flex;flex-wrap:wrap;align-items:center;gap:3px 12px;grid-column:1/-1}
#aiInfo button,#alternate{font-size:14px;color:var(--blue);min-height:34px;padding:4px 0}
#aiInfo button{border:1px solid #b9c3d2;border-radius:10px;padding:6px 11px}
#aiHelp{display:block;margin-top:2px}#termsAI{font-size:12px;color:var(--secondary)}
#mode:before{background:#1616ef}
#feedback{font-variant-numeric:tabular-nums}
@media(max-width:760px){#aiInfo{padding:0 2px;gap:4px 8px;font-size:12px}#aiHelp{margin:0;width:auto}#aiInfo button{padding:4px 8px;font-size:12px;min-height:30px}#alternate{font-size:12px}}
</style>`);
html=replace(html,'<div id="feedback"',`<div id="aiInfo"><button id="exampleAI" type="button">Try an idea</button><span id="aiHelp">First AI build loads about 247 MB</span><a id="termsAI" href="./LFM-LICENSE.txt" target="_blank" rel="noopener">Model licence ↗</a></div>
  <div id="feedback"`);
html=replace(html,"const local = location.protocol === 'http:' && location.hostname === '127.0.0.1';","const local = false;");
html=html.trimEnd().replace(/<\/body>\s*<\/html>$/,'<script type="module" src="./client.mjs"></script>\n</body>\n</html>');
if(!html.includes('src="./client.mjs"')) throw Error('No application entry point');
writeFileSync(join(dest,'index.html'),html+'\n');
for (const name of ['plan.mjs','engine.mjs','client.mjs','NOTICES.txt','LFM-LICENSE.txt',
  'app.webmanifest','petrable-180.png','petrable-192.png','petrable-512.png']) copyFileSync(join(source,name),join(dest,name));
for (const [src,out] of [
  ['wllama/esm/index.js','wllama.js'],
  ['wllama/esm/wasm/wllama.wasm','wllama.wasm'],
  ['wllama-compat/wasm/wllama.wasm','compat.wasm'],
  ['wllama/LICENCE','wllama-LICENSE.txt']
]) copyFileSync(join(vendor,src),join(dest,out));
