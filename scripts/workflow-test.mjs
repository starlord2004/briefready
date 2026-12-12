import assert from 'node:assert/strict';
import {once} from 'node:events';
import {chromium} from 'playwright';
import {createApp} from '../server.ts';

const server = createApp();
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch(process.env.BROWSER_PATH ? {executablePath:process.env.BROWSER_PATH} : {});
try {
  const urls = process.env.RELEASE_URL ? [process.env.RELEASE_URL] : [origin, new URL('../Start.html',import.meta.url).href];
  for (const url of urls) {
    for (const width of [1440,390]) {
      const offline = url.startsWith('file:');
      const page = await browser.newPage({viewport:{width,height:850},offline,reducedMotion:width===390?'reduce':'no-preference'});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('requestfailed', request => errors.push(request.url().slice(0,120)));
      page.on('response',response => { if(response.status()>=400) errors.push(response.url()); });
      page.setDefaultTimeout(9000);
      await page.goto(url);
      const fits = async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
      await fits();
      await page.getByRole('button',{name:width===390?'Play animation':'Pause animation'}).click();
      await page.locator('[data-scene="1"]').click();
      assert.match(await page.locator('#quote').textContent(), /newsletter/);
      await page.locator('[data-scene="2"]').click();
      assert.match(await page.locator('#quote').textContent(), /Keep payments/);
      for (const button of await page.locator('.process button').all()) {
        await button.click();
        assert.ok(await page.locator('dialog').isVisible());
        await page.keyboard.press('Escape');
      }
      await page.locator('#workflow').click();
      await page.locator('[data-source="1"]').click();
      assert.equal(await page.locator('mark.selected').innerText(),'online payments');
      await page.locator('#next').click();
      await page.locator('#remove').check();
      await page.locator('#add').uncheck();
      await page.locator('#next').click();
      assert.match(await page.locator('#draft').innerText(),/remove online payments/);
      await page.locator('#back').click();
      await page.locator('#remove').uncheck();
      await page.locator('#add').check();
      await page.locator('#next').click();
      await page.locator('#launch').click();
      await page.locator('#approve-reply:not(:disabled)').waitFor();
      const choices = page.locator('#scope-choices input');
      assert.equal(await choices.first().isChecked(),false);
      assert.equal(await choices.last().isChecked(),true);
      await fits();
      const original = await page.locator('#source').inputValue();
      await page.locator('#source').fill(original + ' New deadline.');
      assert.ok(await page.locator('#approve-reply').isDisabled());
      page.once('dialog',dialog=>dialog.accept());
      await page.getByRole('button',{name:'Restore analyzed message'}).click();
      assert.equal(await page.locator('#source').inputValue(),original);
      await page.locator('#approve-reply').click();
      assert.match(await page.locator('#checklist').innerText(),/newsletter/i);
      await page.locator('#review-shortcut').click();
      assert.equal(await page.evaluate(()=>document.activeElement.id),'clarifications');
      page.once('dialog',dialog=>dialog.accept());
      await page.locator('#new').click();
      await page.reload();
      await page.locator('#source').waitFor();
      assert.equal(await page.locator('#source').inputValue(),'');
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('Workflow, handoff, approval and blank reload passed at',width,url);
    }
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
