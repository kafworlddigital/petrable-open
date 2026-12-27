import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {site} from '../portable/server.mjs';

const src=readFileSync(new URL('../portable/instant.js',import.meta.url),'utf8');
const I=runInNewContext(src+'\nInstant');
const brief='Build a bakery called Golden Hour in Brighton with a menu and a booking button';
const golden=I.build(brief);

test('the launch bakery is a complete, local site with a menu and a booking draft',()=>{
  assert.equal(I.build(brief),golden);
  assert.equal(I.build('   '),null);
  assert.equal(site(golden),golden);
  assert.equal(I.read(golden).location,'Brighton');
  assert.match(golden,/<title>Golden Hour<\/title>/);
  assert.match(golden,/Butter croissant/);
  assert.match(golden,/id="book"/);
  assert.match(golden,/No booking is made/);
  assert.doesNotMatch(golden,/https?:|fetch\(|localStorage|Build a bakery/);
  assert.doesNotMatch(src,/<\/script/i);
});

test('edits are cumulative, reversible and refuse to overwrite manual changes',()=>{
  const blue=I.edit(golden,'Make it blue');
  const faq=I.edit(blue,'Add an FAQ');
  const revised=I.edit(faq,'Change headline to Fresh every morning');
  assert.match(revised,/<h1>Fresh every morning<\/h1>/);
  assert.match(revised,/--accent:#2456ef/);
  assert.match(revised,/<h2>FAQ<\/h2>/);
  assert.equal(I.edit(faq,'remove the FAQs'),blue);
  assert.equal(I.edit(golden,'Do some unspecified work'),null);
  const handwritten=golden.replace('Butter croissant','Apricot tart');
  assert.equal(I.edit(handwritten,'Make it blue'),null);
  assert.equal(I.update(handwritten,{name:'New title'}),null);
  assert.equal(I.read('<html>no state</html>'),null);
});

test('brand and location do not leak into one another when the order changes',()=>{
  const p=I.build('A black and white photography portfolio for Antoni in Lisbon');
  assert.equal(I.read(p).name,'Antoni');
  assert.equal(I.read(p).location,'Lisbon');
  assert.match(p,/grayscale/);
  const c=I.build('Create a site for a chess club in London called Rook with a weekly schedule');
  assert.equal(I.read(c).name,'Rook');
  assert.equal(I.read(c).location,'London');
  assert.match(c,/<h2>Schedule<\/h2>/);
  assert.match(c,/Blitz/);
  assert.equal(I.read(I.build('Create a website including a headline and gallery')).location,'');
});

test('untrusted model output and quoted text stay inert, including after subsequent edits',()=>{
  const malicious='</script><script>alert(1)</script>';
  const html=I.build('Design a website',{name:malicious,headline:malicious,color:'red;display:none',category:'__proto__',items:[{title:malicious}]});
  assert.equal(site(html),html);
  assert.match(html,/&lt;script&gt;/);
  assert.doesNotMatch(html,/<script>alert|;display:none/);
  assert.equal(I.read(html).name,malicious);
  const changed=I.update(html,{headline:malicious,cta:malicious,location:malicious,items:[{title:malicious,description:malicious}]});
  assert.doesNotMatch(changed,/<script>alert/);
  assert.equal(I.read(changed).items[0].description,malicious);
  assert.equal(I.read(I.edit(changed,'Change headline to $& deals')).headline,'$& deals');
});

test('a pottery shop has relevant products, local cart logic and editable prices',()=>{
  const pottery=I.build('A shop called Glaze for hand-thrown pottery');
  assert.match(pottery,/<title>Glaze<\/title>/);
  assert.match(pottery,/Stoneware mug/);
  assert.match(pottery,/id="bag"/);
  assert.equal(site(pottery),pottery);
  const edit=I.edit(pottery,'Change the breakfast bowl to £19.50');
  assert.match(edit,/Add £19.50/);
  assert.equal(I.read(edit).items[1].price,19.5);
  assert.equal(I.read(edit).items[0].price,24);
  const menu=I.build('A cafe called Coffee Club with flat white £3, espresso £2 and chai £4');
  assert.equal(I.read(menu).items[1].title,'Espresso');
  assert.equal(I.read(menu).items[1].price,2);
});

test('supported layouts compile to standalone HTML and accept structured revisions',()=>{
  for(const category of ['bakery','restaurant','cafe','portfolio','store','service','event','fitness','travel','music','tech','general']) {
    const html=I.build('A bright new site',{category,name:'Example',location:'Bristol',headline:'Welcome',description:'Original',color:'#db504a'});
    assert.equal(I.read(html).category,category);
    assert.equal(site(html),html);
    const changed=I.update(html,{description:'Updated',items:[{title:'One',description:'A small thing'}]});
    assert.equal(I.read(changed).description,'Updated');
    assert.equal(I.read(changed).name,'Example');
    assert.equal(I.read(changed).items[0].title,'One');
  }
});
