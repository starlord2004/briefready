import {chromium} from 'playwright';
import {createApp} from '../server.ts';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {decodeOffer} from '../public/handoff.js';
const server=createApp();
server.listen(0,'127.0.0.1');
await once(server,'listening');
const browser=await chromium.launch(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{});
const second=process.env.TEST_LIVE==='1'?await chromium.launch(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{}):null;
const starts=process.env.RELEASE_URL?[process.env.RELEASE_URL]:['http://127.0.0.1:'+server.address().port+'/',new URL('../Start.html',import.meta.url).href];
try{
  const live=process.env.TEST_LIVE==='1';
  for(const start of live?starts.slice(0,1):starts)for(const protectedMode of [true,false]){
    const owner=await browser.newPage({viewport:{width:1440,height:900}});
    const client=await (second??browser).newPage({viewport:{width:390,height:844}});
    const errors=[];
    for(const p of [owner,client]){
      p.setDefaultTimeout(14000);
      p.on('pageerror',e=>errors.push(e.message));
      if(live)p.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,150));});
    }
    await owner.goto(start);
    await owner.locator('#client-text').fill('Build a website. Include online payments. We will supply the images.');
    await owner.getByRole('button',{name:'Build my brief'}).click();
    await owner.locator('#notes').fill('PRIVATE NOTES');
    await owner.locator('#checklist input').last().check();
    await owner.locator('#reply').fill('Drop payments. Add search. Add a booking form.');
    await owner.locator('#preview-reply').click();
    const tools=owner.locator('#client-tools');
    await tools.locator('summary').click();
    let secret;
    if(protectedMode){
      await tools.getByText('Require a review code').click();
      secret=await tools.getByLabel('New review code').inputValue();
      await tools.getByText('Create protected link').click();
      await tools.locator('a').waitFor();
      assert.ok(await owner.locator('#approve-reply').isDisabled());
    }else await tools.getByText('Create review link').click();
    const url=await tools.locator('a').getAttribute('href');
    const packet=decodeOffer(new URL(url).hash);
    if(secret)assert.ok(!JSON.stringify(packet).includes(secret));
    assert.doesNotMatch(JSON.stringify(packet),/PRIVATE NOTES|supply the images/);
    assert.equal(packet.items.length,3);
    await client.goto(url);
    await client.getByText('This work is already complete.').waitFor();
    if(process.env.CAPTURE_REVIEW)await client.screenshot({path:'../outputs/client-review.png',fullPage:true});
    const rows=client.locator('fieldset');
    for(const [i,v] of ['Decline','Approve','Request edits'].entries())await rows.nth(i).getByLabel(v,{exact:true}).check();
    await client.locator('#reviewer').fill('Reviewer R');
    await client.locator('#confirm-decisions').check();
    await client.locator('#finish-review').click();
    assert.equal(await client.locator('#client-result').isVisible(),false);
    await client.locator('#feedback').fill('Please add a reservation calendar instead.');
    await client.locator('#confirm-decisions').check();
    await rows.nth(0).getByLabel('Approve',{exact:true}).check();
    assert.equal(await client.locator('#confirm-decisions').isChecked(),false);
    await rows.nth(0).getByLabel('Decline',{exact:true}).check();
    await client.reload();
    assert.match(await client.locator('#feedback').inputValue(),/reservation calendar/);
    await client.locator('#confirm-decisions').check();
    if(secret){
      const field=client.getByLabel(/Review code sent/);
      await field.fill('wrong');
      await client.locator('#finish-review').click();
      await client.waitForFunction(()=>document.querySelector('input[type=password]').validity.customError);
      await field.fill(secret);
    }
    await client.locator('#finish-review').click();
    await client.locator('#client-result').waitFor();
    const response=await client.locator('#return-text').inputValue();
    if(secret)assert.ok(!response.includes(secret));
    await client.reload();
    assert.equal(await client.locator('#return-text').inputValue(),response);
    const downloading=client.waitForEvent('download');
    await client.locator('#download-response').click();
    const file=await (await downloading).path();
    assert.ok(await client.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await owner.reload();
    await tools.locator('summary').click();
    const paste=tools.getByLabel('Client response',{exact:true});
    const check=tools.getByText('Check response',{exact:true});
    await paste.fill('invalid');
    await check.click();
    assert.match(await tools.getByRole('status').innerText(),/complete response/);
    const mismatch=JSON.parse(response);
    mismatch.offer.items.reverse();
    await paste.fill(JSON.stringify(mismatch));
    await check.click();
    assert.match(await tools.getByRole('status').innerText(),/different or outdated/);
    if(secret){
      const field=tools.getByLabel('Original review code');
      await field.fill('wrong');
      await paste.fill(response);await check.click();
      await tools.getByText(/Incorrect review code/).waitFor();
      await field.fill(secret);
      const altered=JSON.parse(response);altered.votes[0]='Approve';
      await paste.fill(JSON.stringify(altered));await check.click();
      await tools.getByText(/verification failed/).waitFor();
      assert.ok(await owner.locator('#approve-reply').isDisabled());
    }
    await paste.fill(response);
    const upload=tools.locator('input[type=file]');
    for(const [buffer,warning] of [[Buffer.alloc(100001),/too large/],[Buffer.from('{'),/File not loaded/]]){
      await upload.setInputFiles({name:'broken.json',mimeType:'application/json',buffer});
      await tools.getByRole('status').filter({hasText:warning}).waitFor();
      assert.equal(await paste.inputValue(),response);
    }
    if(live){
      await paste.fill('');
      await tools.getByText('Receive live',{exact:true}).click();
      await tools.getByText(/Listening for 15/).waitFor({timeout:22000});
      await client.getByText('Send live',{exact:true}).click();
      await client.getByText(/Delivered to the workspace/).waitFor({timeout:24000});
      assert.equal(await paste.inputValue(),response);
      console.log('Cross-context WebRTC delivery acknowledged',protectedMode);
    }else{
      await upload.setInputFiles(file);
      await tools.getByText(/File loaded/).waitFor();
    }
    await check.click();
    if(secret)await tools.getByText(/Review code verified/).first().waitFor();
    assert.match(await tools.innerText(),/Reviewer R/);
    assert.match(await owner.locator('#checklist').innerText(),/payments/);
    assert.doesNotMatch(await owner.locator('#checklist').innerText(),/search/);
    assert.equal(await owner.locator('#scope-choices input').first().isDisabled(),true);
    await owner.locator('#approve-reply').evaluate(button=>{button.click();button.click();});
    assert.equal(await owner.locator('#revision-history > details').count(),1);
    await owner.reload();
    assert.equal(await owner.locator('#revision-history > details').count(),1);
    const list=await owner.locator('#checklist').innerText();
    assert.match(list,/payments/i);
    assert.match(list,/search/i);
    assert.doesNotMatch(list,/booking form/i);
    assert.match(await owner.locator('#revision-history').textContent(),/Reviewer R/);
    await owner.locator('#revision-history').locator('..').locator('summary').first().click();
    await owner.locator('#revision-history summary').first().click();
    await owner.getByRole('button',{name:'Review client comments'}).click();
    assert.match(await owner.locator('#reply').inputValue(),/reservation calendar/);
    await client.goto(url.split('#')[0]+'#review=broken');
    await client.getByText(/incomplete/).waitFor();
    assert.deepEqual(errors,[]);
    console.log('Two isolated browser contexts: mixed votes, private notes, file import, stale and invalid responses, confirmation and reload passed',start);
    await client.close();await owner.close();
  }
}finally{await second?.close();await browser.close();server.closeAllConnections();server.close();}
