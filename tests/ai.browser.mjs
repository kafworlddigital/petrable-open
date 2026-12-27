// Build the network edition first. The default checks never download weights.
import {createRequire} from 'node:module';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import test from 'node:test';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const base='https://example.test/ai/';
const root=resolve(process.env.PETRABLE_AI_DIR||'dist/ai');
const types={webmanifest:'application/manifest+json',png:'image/png',mjs:'text/javascript',js:'text/javascript',wasm:'application/wasm',html:'text/html;charset=utf-8'};
for(const engine of [chromium,webkit]){
  test('no automatic weights, no hidden fallback, stop and explicit switching in '+engine.name(),async t=>{
    const browser=await engine.launch(engine===chromium && process.env.CHROME_CHANNEL ? {channel:process.env.CHROME_CHANNEL}:{});
    t.after(()=>browser.close());
    const page=await browser.newPage({viewport:{width:390,height:844}});
    page.setDefaultTimeout(6000);
    const other=[],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    let wait=false,release;
    await page.route('**/*',async route=>{
      const r=route.request();
      if(r.url().startsWith(base)){
        const name=r.url().slice(base.length)||'index.html';
        assert.match(name,/^[a-z0-9.-]+$/i);
        return route.fulfill({body:readFileSync(resolve(root,name)),contentType:types[name.split('.').pop()]});
      }
      other.push(r);
      if(wait) await new Promise(r=>{release=r});
      return route.abort('failed').catch(()=>{});
    });
    await page.goto(base);
    const home = await page.locator('link[rel=manifest]').getAttribute('href');
    assert.equal(home, './app.webmanifest');
    const metadata = JSON.parse(readFileSync(resolve(root,home),'utf8'));
    assert.equal(metadata.display,'standalone');
    assert.equal(metadata.name,'Petrable');
    for (const path of [metadata.scope, metadata.start_url, metadata.id]) {
      assert.equal(new URL(path, new URL(home, base)).href, base, 'Launch the AI edition, including at a subpath');
    }
    const touch = await page.locator('link[rel=apple-touch-icon]').getAttribute('href');
    assert.equal(touch,'./petrable-180.png');
    for (const icon of [...metadata.icons, {src:touch,sizes:'180x180'}]) {
      const size = await page.evaluate(async src => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return image.naturalWidth+'x'+image.naturalHeight;
      },icon.src);
      assert.equal(size,icon.sizes);
    }
    await page.locator('#mode').filter({hasText:'Browser AI'}).waitFor();
    assert.equal(other.length,0);
    const prompt='Build a bakery called North Star in Glasgow';
    await page.fill('#prompt',prompt);
    await page.click('#submit');
    await page.locator('#feedback').filter({hasText:'Try again'}).waitFor();
    assert.equal(await page.inputValue('#prompt'),prompt);
    const headline=page.frameLocator('#canvas').locator('h1');
    assert.equal(await headline.innerText(),'After Hours');
    assert.equal(other.length,1);
    assert.equal(other[0].method(),'GET');
    assert.equal(other[0].postData(),null);
    assert.equal(new URL(other[0].url()).hostname,'huggingface.co');
    assert.doesNotMatch(decodeURIComponent(other[0].url()),/North Star|Glasgow/);
    wait=true;
    const request=page.waitForRequest('https://huggingface.co/**');
    await page.click('#submit');
    await request;
    await page.locator('#submit[aria-label="Stop generation"]').click();
    release?.();
    await page.locator('#feedback').filter({hasText:'Stopped'}).waitFor();
    assert.equal(await headline.innerText(),'After Hours');
    assert.equal(await page.inputValue('#prompt'),prompt);
    await page.click('#alternate');
    await page.click('#submit');
    await page.frameLocator('#canvas').locator('header').filter({hasText:'North Star'}).waitFor();
    assert.equal(await page.innerText('#mode'),'Instant build');
    assert.equal(other.length,2);
    assert.deepEqual(errors,[]);
  });
}
