import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyEdit, generate, makeServer, site } from '../portable/server.mjs';

const page = '<html><body><p>£50</p><script>let a=2*25;let b=2*25;</script></body></html>';
const request = {previous:page, prompt:'Charge £30 an hour'};
const answer = content => ({model:'qwen2.5-coder:14b', done:true, done_reason:'stop', message:{content}});
const patch = (find, replace) => JSON.stringify({changes:[{find,replace}]});

test('a quick edit keeps unrelated markup and treats dollar signs literally', async () => {
  const changed = await generate(request, undefined, async (url, signal, body) => {
    assert.equal(url,'/api/chat');
    assert.equal(body.format,'json');
    assert.equal(body.stream,false);
    return answer(patch('£50','$&'));
  });
  assert.equal(changed,page.replace('£50',() => '$&'));
});

test('a real repeated calculation pattern triggers one complete rewrite, never a partial edit', async () => {
  let calls = 0;
  const changed = await generate(request, undefined, async (url, signal, body) => {
    calls++;
    if (calls === 1) return answer(patch('2*25','2*30'));
    assert.equal(body.format,undefined);
    assert.ok(body.messages[1].content.includes(page));
    return answer(page.replaceAll('2*25','2*30').replace('£50','£60'));
  });
  assert.equal(calls,2);
  assert.equal(changed.match(/2\*30/g).length,2);
  assert.ok(changed.includes('£60'));
  assert.throws(()=>applyEdit(page,patch('2*25','2*30')),/Ambiguous/);
});

test('invalid edits do not overwrite an older working document or run scripts on the server', async () => {
  const inert = '<html><body><script>throw Error("must not execute")</script></body></html>';
  assert.equal(site(inert),inert);
  assert.throws(()=>site('<html><body><script>const = 1</script></body></html>'));
  assert.throws(()=>applyEdit(page,patch('£50','£50')),/Unchanged/);
  assert.throws(()=>applyEdit(page,patch('missing','x')),/Ambiguous/);
  for (const response of [{...answer(page), done_reason:'length'}, {...answer(page),model:'remote'}]) {
    await assert.rejects(generate(request, undefined, async ()=>response),/Incomplete/);
  }
});

test('local service limits prompt size, rejects cross-origin builds and returns no provider details on failure',async t=>{
  let attempts = 0;
  const server = makeServer('builder',async()=>true, async input => {
    attempts++;
    if(input.prompt==='fail') throw Error('private diagnostic');
    return page;
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin = 'http://127.0.0.1:'+server.address().port;
  const post = (data, from = origin) => fetch(origin+'/build',{method:'POST',headers:{origin:from,'Content-Type':'application/json'},body:JSON.stringify(data)});
  assert.equal((await post(request,'https://other.invalid')).status,403);
  assert.equal((await post(request,'null')).status,403);
  assert.equal((await post({prompt:'  ',previous:''})).status,400);
  assert.equal((await post({prompt:'x'.repeat(1601),previous:''})).status,400);
  assert.equal((await post({prompt:'x',previous:'x'.repeat(90000)})).status,413);
  assert.equal(attempts,0);
  const failure=await post({...request,prompt:'fail'});
  assert.equal(failure.status,422);
  assert.doesNotMatch(await failure.text(),/private diagnostic/);
  assert.equal((await (await post(request)).json()).html,page);
  assert.equal(attempts,2);
});

test('portable demo has isolated scripts and contains no deployment or key configuration',()=>{
  const html=readFileSync(new URL('../portable/Petrable.html',import.meta.url),'utf8');
  assert.match(html,/sandbox="allow-scripts"/);
  assert.doesNotMatch(html,/allow-same-origin|convex\.(cloud|site)|api_key|Bearer |<script[^>]* src=|<link[^>]* href="https?:/i);
});

test('an edited static mock-up cannot silently discard an interactive site script', async () => {
  const staticPage = '<html><body>£60</body></html>';
  await assert.rejects(generate(request, undefined, async () => answer(staticPage)), /Lost JavaScript/);
});
