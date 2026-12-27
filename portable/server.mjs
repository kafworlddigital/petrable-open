// Run with Node 24+ from a checkout or the portable folder. No cloud credentials.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { unwrapSiteHtml } from '../backend/convex/webGeneration.ts';

const engine = 'http://127.0.0.1:11434';
const model = 'qwen2.5-coder:14b';
const limit = 20000;

async function ollama(path, signal, body) {
  const result = await fetch(engine + path, {
    signal, redirect: 'error',
    ...(body && {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)})
  });
  if (!result.ok) throw new Error('Local model unavailable');
  return result.json();
}

async function available() {
  const tags = await ollama('/api/tags', AbortSignal.timeout(2500));
  return tags.models.some(m => m.name === model && m.details?.family === 'qwen2' && !m.remote_model && !m.remote_host);
}

// Parse inline scripts without running generated code on the host.
export function site(raw) {
  const html = unwrapSiteHtml(raw);
  if (html.length > limit) throw new Error('Site too long');
  for (const [, attr, js] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (!/\btype\s*=\s*["']?(?:application\/(?:ld\+)?json|text\/plain)/i.test(attr)) new Script(js);
  }
  return html;
}

// Small edits use exact, single-occurrence replacements so the model needn't
// reproduce the whole document. A failed patch leaves the current site intact.
export function applyEdit(previous, answer) {
  const {changes} = JSON.parse(answer);
  if (!Array.isArray(changes) || !changes.length || changes.length > 12) throw new Error('Bad edit');
  let next = previous;
  for (const {find, replace} of changes) {
    if (typeof find !== 'string' || !find || typeof replace !== 'string' ||
        !next.includes(find) || next.indexOf(find) !== next.lastIndexOf(find)) throw new Error('Ambiguous edit');
    next = next.replace(find, () => replace);
    if (next.length > limit) throw new Error('Site too long');
  }
  return checkEdit(previous, next);
}

function checkEdit(previous, next) {
  if (next === previous) throw new Error('Unchanged');
  // A model may return a visually plausible mock-up that silently loses all the behaviour.
  if (/<script\b/i.test(previous) && !/<script\b/i.test(next)) throw new Error('Lost JavaScript');
  return site(next);
}

const instructions = `Build a beautifully art-directed responsive single-page website. Return just one complete HTML5 document, from <!doctype html> to </html>, with title, viewport, inline CSS and short ordinary inline JS. No markdown or explanation. Keep under 2200 tokens. All features must work offline, including the main button. No dependencies, network, forms that submit, images, web storage, modules or external links. Use inline SVG or CSS for striking original artwork. Design like a professional editorial poster. Follow the requested colours. Use a strong typographic hierarchy, large tight headlines, custom-styled buttons and an intentional visual motif. Avoid browser-default controls. Use a labelled responsive layout, with a wide two-column composition on desktop and stacked sections on mobile. No clipping. For calculators, always show the current input values, units, unit price and calculated result. Keep one source of truth and one function for updates.`;
const editing = `Edit the supplied website as requested. Return a JSON object {"changes":[{"find":"exact old code","replace":"new code"}]}. Use the shortest unique literal substring of the HTML for each find. It must match once, exactly, including whitespace. No regular expressions. Keep all scripts functional and preserve unrelated content. Keep it offline and self-contained. Avoid rewriting the document.`;

export async function generate({prompt, previous}, signal, request = ollama) {
  async function complete(patch) {
    const result = await request('/api/chat', signal, {
      model, stream: false, keep_alive: '2m',
      messages: [{role: 'system', content: patch ? editing : instructions + (previous ? ' Edit the given page exactly as requested. Preserve all other functionality and styling. Return the complete updated HTML document.' : '')},
        {role:'user', content: previous ? previous + '\n\nChange request: ' + prompt : prompt}],
      options: {num_ctx: 8192, num_predict: patch ? 1400 : 3000, temperature: previous ? 0 : 0.4},
      ...(patch && {format:'json'})
    });
    if (result.model !== model || !result.done || result.done_reason !== 'stop') throw new Error('Incomplete');
    return result.message.content;
  }
  if (previous) {
    const patch = await complete(true);
    try { return applyEdit(previous, patch); }
    catch { /* An ambiguous patch is safer to regenerate than to guess. */ }
  }
  const html = unwrapSiteHtml(await complete(false));
  return previous ? checkEdit(previous, html) : site(html);
}

export function makeServer(page, ready = available, build = generate) {
  let busy = false;
  const server = createServer(async (req, res) => {
    const host = '127.0.0.1:' + server.address().port;
    const reply = (status, data) => {
      res.writeHead(status, {
        'Content-Type': typeof data === 'string' ? 'text/html;charset=utf-8' : 'application/json',
        'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
        'Referrer-Policy':'no-referrer'
      });
      res.end(typeof data === 'string' ? data : JSON.stringify(data));
    };
    if (req.headers.host !== host) return reply(403, {});
    if (req.method === 'GET' && req.url === '/') return reply(200, page);
    if (req.method === 'GET' && req.url === '/status') {
      return reply(200, {ready: await ready().catch(() => false), model});
    }
    if (req.url !== '/build' || req.method !== 'POST') return reply(404, {});
    if (req.headers.origin !== 'http://' + host || req.headers['content-type'] !== 'application/json') return reply(403, {});
    if (busy) return reply(409, {error:'A local build is already running. Try again in a moment.'});
    busy = true;
    const stop = new AbortController();
    res.on('close', () => stop.abort());
    try {
      let data = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        data += chunk;
        if (data.length > 90000) return reply(413, {});
      }
      let input;
      try { input = JSON.parse(data); } catch { return reply(400, {}); }
      if (typeof input?.prompt !== 'string' || !input.prompt.trim() || input.prompt.length > 1600 ||
          typeof input.previous !== 'string' || input.previous.length > limit) return reply(400, {});
      if (!await ready()) return reply(503, {error:'Start Ollama with the local Qwen coder model.'});
      const html = await build(input, AbortSignal.any([stop.signal, AbortSignal.timeout(180000)]));
      reply(200, {html, model});
    } catch {
      reply(422, {error:'The model could not finish a valid change. Your last version is safe. Try a smaller request.'});
    } finally { busy = false; }
  });
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const page = readFileSync(new URL('./Petrable.html', import.meta.url), 'utf8');
  const server = makeServer(page);
  server.listen(0, '127.0.0.1', () => console.log('Open Petrable at http://127.0.0.1:' + server.address().port + '/'));
}
