import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createApp} from '../server.ts';
import {once} from 'node:events';
const server=createApp();
server.listen(0,'127.0.0.1');
await once(server,'listening');
const browser=await chromium.launch(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{});
try {
 for(const start of ['http://127.0.0.1:'+server.address().port+'/',new URL('../Start.html',import.meta.url).href]){
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(start);
  await page.getByRole('link',{name:'Sign in',exact:true}).click();
  async function enter(handle,create=false,password='example-only-passphrase'){
    if(create)await page.locator('#auth-switch').click();
    await page.locator('#auth-handle').fill(handle);
    if(create)await page.locator('#auth-name').fill(handle);
    await page.locator('#auth-password').fill(password);
    await page.locator('#auth-submit').click();
  }
  await enter('judge_a',true);
  await page.locator('#profile-name').fill('Lead reviewer');
  await page.getByRole('button',{name:'Save profile'}).click();
  await page.getByText('Profile updated.',{exact:true}).waitFor();
  await page.locator('#guest-return').click();
  await page.locator('#source').fill('Build a website for the Acorn studio.');
  await page.locator('#analyze').click();
  await page.locator('#save').click();
  await page.getByText('Project saved on this device.',{exact:true}).waitFor();
  assert.ok(!await page.evaluate(()=>JSON.stringify(localStorage).includes('Acorn')));
  await page.locator('#account-open').click();
  await page.locator('#profile-count').waitFor();
  assert.equal(await page.locator('#profile-count').innerText(),'1 saved project');
  await page.locator('#sign-out').click();
  await enter('judge_a',false,'incorrect-password');
  await page.getByText('Check your username and password.',{exact:true}).waitFor();
  await enter('judge_b',true);
  await page.locator('#guest-return').click();
  await page.locator('#history').click();
  await page.getByText('No saved projects yet.').waitFor();
  await page.locator('#close').click();
  await page.locator('#account-open').click();
  await page.locator('#sign-out').click();
  await enter('judge_a');
  await page.locator('#profile-form').waitFor();
  assert.equal(await page.locator('#profile-name').inputValue(),'Lead reviewer');
  await page.locator('#guest-return').click();
  await page.locator('#history').click();
  await page.getByRole('button',{name:'Open',exact:true}).click();
  assert.match(await page.locator('#source').inputValue(),/Acorn/);
  assert.deepEqual(errors,[]);
  console.log('Registration, profile edit, sign-out, wrong password, isolated encrypted saves and reopen passed for '+new URL(start).protocol);
  await page.close();
 }
}finally{await browser.close();server.closeAllConnections();server.close();}
