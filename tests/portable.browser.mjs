// Optional browser regressions. Run with Node and Playwright on the module path.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
for (const engine of [chromium,webkit]) {
  test('standalone shop, price replay, code recovery and export in '+engine.name(),async t=>{
    const browser=await engine.launch(engine===chromium && process.env.CHROME_CHANNEL ? {channel:process.env.CHROME_CHANNEL} : {});
    t.after(()=>browser.close());
    const page=await browser.newPage({viewport:{width:1360,height:900}});
    page.setDefaultTimeout(4500);
    const errors=[],outbound=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',m=>{if (['error','warning'].includes(m.type())) errors.push(m.text())});
    page.on('request',r=>{if (/^https?:/.test(r.url())) outbound.push(r.url())});
    const url=new URL('../portable/Petrable.html',import.meta.url).href;
    await page.goto(url);
    assert.equal(page.url(),url);
    assert.match(await page.title(),/Petrable/);
    const shop=page.frameLocator('#canvas');
    const click=id=>page.locator('#'+id).click();
    const wait=async (selector, text)=>shop.locator(selector).filter({hasText:text}).first().waitFor();
    assert.equal(await page.locator('#mode').innerText(),'Instant build');
    await wait('h1','After Hours');
    await shop.locator('#add').click();
    await shop.locator('.sleeve').first().click();
    await shop.locator('#bag').click();
    await wait('#total','£42');
    await shop.locator('.line button').first().click();
    await wait('#total','£18');
    await shop.locator('#close').click();
    await click('sale');
    await wait('#add','£19');
    await shop.locator('#add').click();
    await shop.locator('#bag').click();
    await wait('#total','£19');
    await click('undo'); await wait('#add','£24');
    await click('redo'); await wait('#add','£19');
    await click('phone');
    assert.ok((await page.locator('#canvas').boundingBox()).width<=390);
    await click('colour');
    await page.getByRole('button',{name:'Warm orange'}).waitFor();
    await click('headline');
    await page.locator('#prompt').press('Enter');
    await wait('h1','Midnight');
    await click('wide');
    await click('code');
    const source=page.locator('#source');
    const working=await source.inputValue();
    await source.fill('<html>');
    await click('apply');
    assert.match(await page.locator('#feedback').innerText(),/complete HTML/);
    await source.fill(working.replace('Midnight','Sunrise'));
    await click('apply');
    await wait('h1','Sunrise');
    const [download]=await Promise.all([page.waitForEvent('download'),click('download')]);
    const site=await readFile(await download.path(),'utf8');
    assert.ok(site.includes('Sunrise') && site.includes('Content-Security-Policy'));
    assert.doesNotMatch(site,/Website request|\/build|\/status|Replayed a saved/);
    for(const width of [320,390,768,1360]){
      await page.setViewportSize({width,height:844});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.ok(await shop.locator('body').evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.fill('#prompt','Make the price £17');
    await click('submit');
    await wait('#add','£17');
    await shop.locator('#add').click();
    await shop.locator('#bag').click();
    await wait('#total','£17');
    await page.fill('#prompt','Build a bakery called Golden Hour in Brighton with a menu and a booking button');
    await click('submit');
    await wait('header','Golden Hour');
    await wait('main','Brighton');
    await shop.locator('#book').click();
    await shop.locator('#date').fill('2030-01-01');
    await shop.locator('#prepare').click();
    assert.match(await shop.locator('#draft').inputValue(),/for 2 on 2030-01-01/);
    await shop.locator('#message [data-close]').click();
    await click('tint');
    assert.match(await source.inputValue(),/--accent:#[0-9a-f]+/i);
    await click('faq');
    await wait('summary','How do I get started');
    await page.fill('#prompt','Change headline to Early risers');
    await page.locator('#prompt').press('Enter');
    await wait('h1','Early risers');
    await click('undo');
    await wait('h1','Fresh from the oven');
    await click('redo');
    await wait('h1','Early risers');
    await page.fill('#prompt','Invent a database for all of my clients');
    await click('new'); // retain a typed brief when switching modes
    assert.match(await page.inputValue('#prompt'),/my clients/);
    await click('new');
    await page.fill('#prompt','Add a production database');
    await click('submit');
    await page.locator('#feedback').filter({hasText:'custom changes'}).waitFor();
    await wait('h1','Early risers');
    await click('code');
    const old=await source.inputValue();
    await source.fill(old.replace('Early risers','Hand edited'));
    await click('new');
    assert.match(await page.innerText('#feedback'),/Apply/);
    assert.match(await source.inputValue(),/Hand edited/);
    await click('apply');
    await wait('h1','Hand edited');
    await page.fill('#prompt','Make it green');
    await click('submit');
    await wait('h1','Hand edited');
    await click('undo');
    await wait('h1','Early risers');
    await click('new');
    await page.fill('#prompt','A shop called Glaze with a shopping bag and pottery at £29.95');
    await click('submit');
    await wait('header','Glaze');
    await shop.locator('[data-add]').first().click();
    await shop.locator('#bag').click();
    await wait('#total','£29.95');
    await shop.locator('#lines button').first().click();
    await wait('#total','empty');
    const [product]=await Promise.all([page.waitForEvent('download'),click('download')]);
    assert.equal(product.suggestedFilename(),'glaze.html');
    const exported=await readFile(await product.path(),'utf8');
    assert.doesNotMatch(exported,/Website request|#composer|A shop called Glaze/);
    const standalone=await browser.newPage();
    standalone.setDefaultTimeout(4000);
    standalone.on('pageerror',error=>errors.push(error.message));
    standalone.on('request',r=>{if (/^https?:/.test(r.url())) outbound.push(r.url())});
    await standalone.setContent(exported);
    await standalone.locator('[data-add]').first().click();
    await standalone.locator('#bag').click();
    assert.equal(await standalone.innerText('#total'),'Total £29.95');
    assert.deepEqual(outbound,[]);
    assert.deepEqual(errors,[]);
  });
}

test('optional browser AI is gated by availability, accepts plain text only and leaves the old page on failure',async t=>{
  const browser=await chromium.launch(process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  page.setDefaultTimeout(4000);
  // Exercise the Prompt API boundary with no dependency on an installed model.
  await page.addInitScript(()=>{
    window.ready='downloadable';
    window.creations=0;
    window.releases=0;
    Object.defineProperty(window,'LanguageModel',{value:{
      availability:async()=>window.ready,
      create:async()=>{
        window.creations++;
        return {
          prompt:async(_,options)=>window.mockText==='wait'
            ? new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(Error('stop'))))
            : window.mockText,
          destroy:()=>window.releases++
        };
      }
    }});
  });
  await page.goto(new URL('../portable/Petrable.html',import.meta.url).href);
  await page.fill('#prompt','Build a bakery called Golden Hour');
  await page.click('#submit');
  await page.click('#mode');
  assert.equal(await page.locator('#polish').isVisible(),false);
  assert.equal(await page.evaluate(()=>window.creations),0);
  await page.evaluate(()=>{window.ready='available';window.mockText='{"headline":"<b>Bad</b>","description":"text"}'});
  await page.click('#mode');
  await page.click('#polish');
  assert.match(await page.innerText('#feedback'),/unchanged/);
  const frame = page.frameLocator('#canvas');
  await frame.locator('h1').filter({hasText:'Fresh from the oven'}).waitFor();
  await page.evaluate(()=>window.mockText=JSON.stringify({headline:'Sunrise bakes',description:'Bread and pastries.'}));
  await page.click('#polish');
  await frame.locator('h1').filter({hasText:'Sunrise bakes'}).waitFor();
  await page.evaluate(()=>window.mockText='wait');
  await page.click('#polish');
  await page.click('#submit');
  await page.waitForFunction(()=>window.releases===3);
  assert.match(await page.innerText('#feedback'),/Stopped/);
  await frame.locator('h1').filter({hasText:'Sunrise bakes'}).waitFor();
  await page.click('#undo');
  await frame.locator('h1').filter({hasText:'Fresh from the oven'}).waitFor();
});
