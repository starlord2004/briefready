import assert from 'node:assert/strict';
import {once} from 'node:events';
import {chromium} from 'playwright';
import {createApp} from '../server.ts';

const server = createApp();
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch(process.env.BROWSER_PATH ? {executablePath:process.env.BROWSER_PATH} : {});
  for (const width of [1440,390]) {
    const context = await browser.newContext({viewport:{width,height:900},permissions:['clipboard-read','clipboard-write']});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin);
    await page.getByRole('link',{name:'Analyze a request'}).click();
    await page.locator('#source').waitFor();
    await page.evaluate(()=>localStorage.setItem('briefready.guest-revision.v1',JSON.stringify({ledger:{version:1,pending:{}},result:{originalRequest:''}})));
    await page.reload();
    await page.getByText(/Unable to restore the guest revision/).waitFor();
    assert.equal(await page.locator('#controls').isVisible(),false);
    await page.locator('#analyze').click();
    assert.equal(await page.locator('#studio').isVisible(),false);
    await page.locator('#sample').selectOption({index:1});
    assert.ok((await page.locator('#source').inputValue()).length > 10);
    const request = 'Build a modern five-page website with a contact form. Maybe add online payments. Need it ASAP. No user accounts.';
    await page.locator('#source').fill(request);
    await page.route('**/api/analyze',route=>route.abort(),{times:1});
    await page.locator('#analyze').click();
    await page.waitForFunction(()=>!document.getElementById('analyze').disabled);
    assert.equal(await page.locator('#source').inputValue(),request);
    await page.locator('#analyze').click();
    await page.locator('#brief').waitFor();
    assert.equal(await page.locator('#source').inputValue(), request);
    await page.locator('#filter').selectOption({label:'Confirmed'});
    await page.locator('#requirements button').first().click();
    assert.ok((await page.locator('#evidence mark').textContent()).trim().length);
    await page.locator('#filter').selectOption({label:'Missing'});
    assert.ok((await page.locator('#requirements').innerText()).trim().length);
    const box = page.locator('#checklist input').first();
    await box.check();
    assert.ok(await box.isChecked());
    await page.locator('#copy-checklist').click();
    assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/website|contact form/i);
    await page.locator('#copy-questions').click();
    assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/\?/);
    const question=page.locator('#questions textarea').first();
    await question.fill('Who approves the final page list?');
    assert.match(await page.locator('#brief').inputValue(),/Who approves the final page list\?/);
    await page.locator('#brief').fill('Edited by the project owner.');
    await question.fill('Which pages take priority?');
    assert.equal(await page.locator('#brief').inputValue(),'Edited by the project owner.');
    await page.locator('#copy-brief').click();
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'Edited by the project owner.');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    await page.locator('#save').click();
    await page.reload();
    await page.locator('#history').click();
    await page.getByRole('button',{name:'Open',exact:true}).click();
    assert.equal(await page.locator('#brief').inputValue(),'Edited by the project owner.');
    assert.equal(await page.locator('#source').inputValue(),request);
    assert.ok(await page.locator('#checklist input').first().isChecked());
    const pendingDownload=page.waitForEvent('download');
    await page.locator('#export').click();
    assert.match((await pendingDownload).suggestedFilename(),/\.md$/);
    await page.goto(origin+'/workspace?sample=web');
    await page.locator('#brief').waitFor();
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#new').click();
    await page.waitForURL(origin+'/workspace');
    assert.equal(await page.locator('#source').inputValue(),'');
    assert.deepEqual(errors,[]);
    await context.close();
    console.log('Passed full browser workflow at '+width+'px.');
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
}



