import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
import {applyPlan,parsePlan,taskFor,writeDraft} from '../portable/ai/plan.mjs';

const renderer=runInNewContext(readFileSync(new URL('../portable/instant.js',import.meta.url),'utf8')+'\nInstant');
const initial='Build a floating planetarium called Night Ferry on a canal boat with an evening stargazing programme';
const data={headline:'Sky over the canal',description:'Find August meteor showers in 2024.',section:'Cruises',
  items:[', Viewing deck','1. Sky_maps','• Astronomer talk'],layout:'cards'};
const answer=(o,finish_reason='stop')=>({choices:[{finish_reason,message:{content:JSON.stringify(o)}}]});
const make=(q=initial,values=data)=>applyPlan(renderer,q,null,parsePlan(answer(values)));

test('generation uses a real structured request and does not seed unrelated example content',()=>{
  const req=taskFor(initial);
  assert.ok(req.messages[1].content.includes(initial));
  assert.doesNotMatch(JSON.stringify(req),/roses|peonies|florist/i);
  assert.equal(req.response_format.type,'json_schema');
  assert.ok(req.response_format.json_schema.schema.required.includes('layout'));
});
test('a generated plan sets the actual headline, offerings and layout without invented years or numbering',()=>{
  const html=make(), page=renderer.read(html);
  assert.equal(page.name,'Night Ferry');
  assert.equal(page.description,'Find August meteor showers.');
  assert.equal(page.headline,data.headline);
  assert.equal(page.layout,'cards');
  assert.match(html,/#listing\{display:grid/);
  assert.deepEqual(Array.from(page.items,x=>x.title),['Viewing deck','Sky maps','Astronomer talk']);
  assert.ok(renderer.read(make(initial+' in 2024')).description.includes('2024'));
});
test('new copy preserves the existing plan, layout and prices',()=>{
  const request='Build a bakery called Golden Hour with croissant £4 and rye loaf £7';
  const original=make(request);
  const before=renderer.read(original);
  assert.equal(before.items[1].price,7);
  const plan=parsePlan(answer({...data,headline:'Open at sunrise',layout:'poster'}),before);
  const changed=renderer.read(applyPlan(renderer,'Rewrite for early birds',original,plan));
  assert.equal(changed.headline,'Open at sunrise');
  assert.equal(changed.layout,before.layout);
  assert.deepEqual(changed.items,before.items);
  assert.equal(changed.name,before.name);
});
test('repeat items and section placeholders do not replace the working contextual list',()=>{
  const page=renderer.read(make('A bakery called Golden Hour',{...data,items:['Menu','Menu','Menu'],section:'section1'}));
  assert.equal(page.items[0].title,'Butter croissant');
  assert.equal(page.headline,data.headline);
  assert.notEqual(page.section,'section1');
});
test('malformed, unsafe, partial and unsupported answers cannot be called completed builds',()=>{
  for(const value of [{layout:'url(evil)'},{description:'<script>'},{headline:null},{items:['one']},{description:'https://example.com'}]) {
    assert.throws(()=>parsePlan(answer({...data,...value})));
  }
  assert.throws(()=>parsePlan(answer(data,'length')));
  assert.throws(()=>parsePlan({choices:[]}));
});

test('a failed structured build gets one real shorter generation, never a silent template',async()=>{
  const seen=[];
  const fake={createChatCompletion:async task=>{
    seen.push(task);
    return seen.length===1 ? answer(data,'length') : answer({headline:'Counting shooting stars',description:'Watch from the deck.'});
  }};
  const {plan}=await writeDraft(fake,initial,null,new AbortController().signal,()=>{});
  assert.equal(seen.length,2);
  assert.equal(seen[1].response_format.json_schema.schema.required.length,2);
  const output=applyPlan(renderer,initial,null,plan);
  assert.equal(renderer.read(output).headline,'Counting shooting stars');
  let calls=0;
  await assert.rejects(writeDraft({createChatCompletion:async()=>{calls++;return answer({},'length')}},initial,null,new AbortController().signal,()=>{}));
  assert.equal(calls,2);
});
test('cancellation cannot trigger extra generation or a late save',async()=>{
  const stop=new AbortController();
  let calls=0;
  const fake={createChatCompletion:async()=>{calls++;stop.abort();return answer({})}};
  await assert.rejects(writeDraft(fake,initial,null,stop.signal,()=>{}),{name:'AbortError'});
  assert.equal(calls,1);
});

test('a single rewrite can also change the palette without losing earlier content',()=>{
  const original=make('A pottery shop called Moonrise in York with warm terracotta');
  const request='Rewrite the home page. Keep Saturday workshops and use a deep forest green palette.';
  const plan=parsePlan(answer({...data,headline:'Saturday at the wheel'}),true);
  const after=renderer.read(applyPlan(renderer,request,original,plan));
  assert.equal(renderer.read(original).color,'#b6573c');
  assert.equal(after.color,'#17543c');
  assert.equal(after.headline,'Saturday at the wheel');
  assert.equal(after.name,'Moonrise');
  assert.deepEqual(after.items,renderer.read(original).items);
});
