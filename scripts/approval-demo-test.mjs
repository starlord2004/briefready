import {chromium} from 'playwright';
import {createApp} from '../server.ts';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const server=createApp();
server.listen(0,'127.0.0.1');
await once(server,'listening');
const browser=await chromium.launch(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{});
const start=process.env.RELEASE_URL || 'http://127.0.0.1:'+server.address().port+'/';
try{
  for(const width of [390,1440]){
    const page=await browser.newPage({viewport:{width,height:844},hasTouch:width===390});
    page.setDefaultTimeout(12000);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto(start);
    const press=locator=>width===390?locator.tap():locator.click();
    await press(page.getByRole('link',{name:'Try client approval'}));
    await page.locator('#client-launch').waitFor();
    assert.equal(await page.evaluate(()=>scrollY),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await press(page.getByRole('button',{name:'Review on another device'}));
    assert.ok(await page.locator('#listen-live').isVisible());
    await page.route('**/vendor/peer.js',route=>route.abort());
    await press(page.locator('#listen-live'));
    await page.getByText(/Live connection unavailable/).waitFor();
    assert.ok(await page.getByText('Copy review link',{exact:true}).isEnabled());
    const [client]=await Promise.all([page.waitForEvent('popup'),press(page.locator('#client-launch'))]);
    client.setDefaultTimeout(12000);
    client.on('pageerror',err=>errors.push(err.message));
    await press(client.locator('fieldset').first().getByLabel('Decline'));
    await press(client.locator('fieldset').last().getByLabel('Approve'));
    await client.locator('#reviewer').fill('Sample reviewer');
    await client.locator('#confirm-decisions').check();
    await press(client.locator('#finish-review'));
    await press(client.getByRole('button',{name:'Return to workspace tab'}));
    await client.getByText(/Response received/).waitFor();
    await page.bringToFront();
    assert.doesNotMatch(await page.locator('#checklist').innerText(),/newsletter/);
    await press(page.getByText('Check response',{exact:true}));
    assert.doesNotMatch(await page.locator('#checklist').innerText(),/newsletter/);
    await press(page.locator('#approve-reply'));
    assert.match(await page.locator('#checklist').innerText(),/payments[\s\S]*newsletter/i);
    assert.match(await page.locator('#revision-history').innerText(),/Sample reviewer/);
    assert.deepEqual(errors,[]);
    await client.close();await page.close();
    console.log(width,'homepage → client decisions → tab return → manual approval passed');
  }
}finally{await browser.close();server.closeAllConnections();server.close();}
