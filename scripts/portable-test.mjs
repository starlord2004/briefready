import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {analyze} from '../lib/engine.ts';

const browser=await chromium.launch(process.env.BROWSER_PATH ? {executablePath:process.env.BROWSER_PATH} : {});
try {
  const context=await browser.newContext({offline:true,viewport:{width:390,height:844}});
  const page=await context.newPage();
  const network=[];
  const errors=[];
  page.on('request',r=>{if(/^https?:/.test(r.url())) network.push(r.url());});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('../Start.html',import.meta.url).href);
  await page.getByRole('link',{name:'Analyze a request'}).click();
  const source='Create a mobile application. Budget ₹20,000. Add login. Exclude authentication.';
  const reference=analyze(source);
  await page.locator('#source').fill(source);
  await page.locator('#analyze').click();
  await page.locator('#brief').waitFor();
  assert.equal(await page.locator('#brief').inputValue(),reference.generatedBrief);
  assert.match(await page.locator('#privacy-notice').innerText(),/on your device/);
  const field=page.locator('#questions textarea').first();
  await field.fill('Who will resolve the login conflict?');
  page.once('dialog',async dialog=>{assert.match(dialog.message(),/unsaved/i);await dialog.dismiss();});
  await page.locator('#analyze').click();
  assert.equal(await field.inputValue(),'Who will resolve the login conflict?');
  await page.locator('#save').click();
  await page.reload();
  await page.locator('#history').click();
  await page.getByRole('button',{name:'Open',exact:true}).click();
  assert.equal(await field.inputValue(),'Who will resolve the login conflict?');
  assert.deepEqual(network,[]);
  assert.deepEqual(errors,[]);
  console.log('Offline file passed: same brief as server, question edit guard, save/reopen, zero HTTP requests.');
} finally {await browser.close();}

