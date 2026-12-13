// UI and validation plumbing only. Synthetic answers are never benchmark evidence.
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {readFileSync,mkdtempSync,unlinkSync,rmdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {loadReviews,addresses} from './independent.mjs';

const dir=mkdtempSync(join(tmpdir(),'briefready-qa-'));
const paths=[];
const browser=await chromium.launch(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{});
try {
  const url=process.env.RELEASE_URL || 'https://review.test/';
  for(const part of ['A','B','all']){
    const page=await browser.newPage({viewport:{width:part==='A'?320:1280,height:800}});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',dialog=>dialog.accept());
    if(!process.env.RELEASE_URL) await page.route('https://review.test/**',route=>{
      const name=new URL(route.request().url()).pathname.slice(1);
      if(!['review.html','review.js','review-v1.json'].includes(name))return route.abort();
      return route.fulfill({path:fileURLToPath(new URL('../docs/'+name,import.meta.url))});
    });
    await page.goto(url+'review.html?part='+part);
    const begin=async()=>{
      await page.locator('#code').fill('QA-'+part);
      await page.locator('#intro [type=checkbox]').check();
      await page.locator('#begin').click();
      await page.locator('#review').waitFor();
    };
    await begin();
    const answer=async()=>page.evaluate(()=>{
      if(document.getElementById('request').hidden) document.getElementById('operation').value='unclear';
      else {
        document.getElementById('empty').checked=true;
        document.getElementById('blocker').value='None';
      }
      document.getElementById('entry').requestSubmit();
    });
    await page.locator('#next').click();
    assert.match(await page.locator('#count').innerText(),/^1 /);
    const phrase=await page.locator('#prompt').evaluate(el=>{
      const range=document.createRange();
      range.setStart(el.firstChild,0);
      range.setEnd(el.firstChild,el.textContent.indexOf(' '));
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      return range.toString();
    });
    await page.waitForFunction(()=>document.querySelector('#selection').textContent.startsWith('Selected'));
    await page.locator('#capture').click();
    assert.equal(await page.locator('#titles').inputValue(),phrase);
    await answer();
    await page.reload();
    await begin();
    assert.match(await page.locator('#count').innerText(),/^2 /);
    await page.locator('#back').click();
    assert.equal(await page.locator('#empty').isChecked(),true);
    for(let i=0;i<(part==='all'?70:35);i++) await answer();
    assert.equal(await page.locator('#done').isVisible(),true);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const downloading=page.waitForEvent('download');
    await page.locator('#download').click();
    const file=join(dir,part+'.json');
    await (await downloading).saveAs(file);
    paths.push(file);
    assert.equal(JSON.parse(readFileSync(file)).code,'QA-'+part);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  assert.throws(()=>loadReviews([paths[0]]));
  assert.throws(()=>loadReviews([paths[0],paths[0]]));
  const split=loadReviews(paths.slice(0,2)), full=loadReviews(paths.slice(2));
  assert.deepEqual(split.requests,full.requests);
  assert.deepEqual(split.events,full.events);
  assert.equal(split.requests.length,50);
  assert.equal(split.events.length,20);
  const example={requirements:[{id:'a',title:'Page list'},{id:'b',title:'Content owner'}]};
  const question={relatedRequirementIds:['a','b']};
  assert.equal(addresses(example,question,'Page list'),true);
  assert.equal(addresses(example,question,'Content owner'),false);
  console.log('Synthetic QA only: full and split review, refresh, download, duplicate and incomplete rejection passed.');
} finally {
  await browser.close();
  for(const path of paths) unlinkSync(path);
  rmdirSync(dir);
}
