import assert from 'node:assert/strict';
import {once} from 'node:events';
import {chromium} from 'playwright';
import {createApp} from '../server.ts';

const request = 'Build a bakery website. Include online payments.';
const rejection = 'Add a newsletter signup.';
const reversal = 'Exclude online payments.';
const server = createApp();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = process.env.RELEASE_URL || 'http://127.0.0.1:' + server.address().port;
let browser;

async function preview(page, reply) {
  await page.locator('#reply').fill(reply);
  await page.locator('#preview-reply').click();
  await page.locator('#approve-reply').waitFor();
}

async function reopen(page) {
  await page.locator('#save').click();
  await page.reload();
  await page.locator('#history').click();
  await page.getByRole('button', {name:'Open', exact:true}).click();
  await page.locator('#brief').waitFor();
}

async function exercise(width, offline) {
  const context = await browser.newContext({offline, viewport:{width, height:844}});
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    const errors = [];
    const requests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', req => { if (/^https?:/.test(req.url())) requests.push(req.url()); });
    await page.goto(offline ? new URL('../Start.html', import.meta.url).href : origin);
    await page.getByRole('link', {name:'Try a client scope change'}).click();
    await page.locator('#brief').waitFor();
    assert.equal(await page.locator('#source').inputValue(),request);
    await page.getByRole('link',{name:'Review a clarification'}).click();
    await page.getByRole('button',{name:'Use sample client reply'}).click();
    const mixed = 'Please drop online payments. Add a newsletter signup.';
    assert.equal(await page.locator('#reply').inputValue(),mixed);
    await page.locator('#brief').waitFor();
    const checklist = page.locator('#checklist');
    const history = page.locator('#revision-history');
    const changes = page.locator('#revision-changes');
    const originalChecklist = await checklist.innerText();
    assert.match(originalChecklist, /payments/i);


    const payment = checklist.locator('label').filter({hasText:/payments/i}).locator('input');
    const customQuestion = 'What launch date works for the bakery?';
    const initialQuestions=page.locator('#questions textarea');
    const originalTexts=await initialQuestions.evaluateAll(nodes=>nodes.map(node=>node.value));
    const datePosition=originalTexts.findIndex(text=>/delivery date/i.test(text));
    assert.ok(datePosition>=0);
    assert.ok(originalTexts.slice(0,3).some(text=>/provider/i.test(text)));
    await initialQuestions.nth(datePosition).fill(customQuestion);
    assert.ok((await page.locator('#brief').inputValue()).includes(customQuestion));
    await payment.check();
    await preview(page,'Move payments to phase 2.');
    const impactPanel = page.locator('#impact-preview');
    assert.match(await impactPanel.innerText(),/Remove completed work[\s\S]*online payments/i);
    assert.match(await impactPanel.locator('.confirmation-text').textContent(),/already completed online payments/i);
    assert.match(await changes.innerText(),/Phase conflict/i);
    assert.equal(await changes.getByRole('button').count(),2);
    assert.match(await checklist.innerText(),/payments/i);
    await page.locator('#approve-reply').click();
    await page.reload();
    await page.locator('#brief').waitFor();
    assert.doesNotMatch(await checklist.innerText(),/payments/i);
    assert.match(await page.locator('#brief').inputValue(),/phase 2/i);
    assert.ok((await page.locator('#brief').inputValue()).includes(customQuestion));
    assert.ok(!(await page.locator('#questions textarea').evaluateAll(nodes=>nodes.map(node=>node.value))).some(text=>/provider/i.test(text)));
    assert.match(await history.locator('.decision-record').textContent(),/Remove completed work.*online payments/i);
    await preview(page,'Include online payments.');
    assert.match(await impactPanel.innerText(),/Previously completed.*verify before reuse/i);
    assert.match(await impactPanel.locator('.confirmation-text').textContent(),/Bring back into scope: online payments/i);
    await page.locator('#approve-reply').click();
    assert.equal(await payment.isChecked(),false);
    assert.equal(await history.locator('.decision-record').count(),2);
    assert.match(await history.locator('.decision-record').last().textContent(),/Remove completed work/i);
    const pageQuestion = page.locator('#questions li').filter({has:page.locator('textarea[aria-label]')});
    const fields = await pageQuestion.locator('textarea').evaluateAll(nodes=>nodes.map(node=>node.value));
    const index = fields.findIndex(text=>text.includes('Which pages'));
    assert.ok(index>=0);
    await pageQuestion.nth(index).locator('.answer-question').click();
    await preview(page,'Home, About and Contact.');
    assert.match(await page.locator('#impact-preview').innerText(),/Navigation structure/);
    await page.locator('#approve-reply').click();
    assert.match(await history.textContent(),/Navigation structure/);
    await page.goto(offline ? new URL('../Start.html',import.meta.url).href : origin);
    await page.getByRole('link',{name:'Try a client scope change'}).click();
    await page.locator('#brief').waitFor();
    await preview(page,mixed);
    const choices = page.locator('#scope-choices input');
    await page.getByLabel(/Payments already built/i).check();
    assert.equal(await payment.isChecked(),true);
    await impactPanel.locator('summary').click();
    assert.match(await impactPanel.innerText(),/already completed online payments/i);
    await choices.first().uncheck();
    assert.match(await impactPanel.innerText(),/Keep online payments in scope/i);
    assert.doesNotMatch(await impactPanel.innerText(),/Remove completed work|already completed online payments/i);
    await choices.last().uncheck();
    assert.equal(await page.locator('#approve-reply').isDisabled(),true);
    await choices.last().check();
    await page.reload();
    await page.locator('#approve-reply').waitFor();
    assert.equal(await choices.first().isChecked(),false);
    assert.match(await page.locator('.confirmation-text').textContent(),/Deferred for discussion/);
    await page.locator('#approve-reply').click();
    assert.match(await checklist.innerText(),/payments/i);
    assert.match(await checklist.innerText(),/newsletter/i);
    assert.match(await history.textContent(),/Deferred for discussion/);
    assert.equal(await payment.isChecked(),true);
    assert.match(await history.locator('.decision-record').innerText(),/Keep in scope/i);
    await history.getByRole('button',{name:'Revisit this change'}).click();
    await page.locator('#brief').fill('Handwritten brief for our client.');
    assert.match(await page.locator('#reply').inputValue(),/drop online payments/i);
    assert.doesNotMatch(await page.locator('#reply').inputValue(),/newsletter/i);
    await page.locator('#preview-reply').click();
    await page.locator('#approve-reply').waitFor();
    assert.match(await impactPanel.innerText(),/Remove completed work/i);
    assert.equal(await changes.locator('article').count(),1);
    await page.locator('#approve-reply').click();
    assert.equal(await page.locator('#brief').inputValue(),'Handwritten brief for our client.');
    assert.match(await history.locator('.decision-record').first().innerText(),/Manual draft kept/);
    assert.doesNotMatch(await checklist.innerText(),/payments/i);
    assert.match(await checklist.innerText(),/newsletter/i);
    await page.goto(offline ? new URL('../Start.html',import.meta.url).href : origin);
    await page.getByRole('link',{name:'Try a client scope change'}).click();
    await page.locator('#brief').waitFor();
    await preview(page, rejection);
    assert.match(await changes.innerText(), /newsletter/i);
    assert.equal(await checklist.innerText(), originalChecklist);
    await page.reload();
    await page.locator('#reject-reply').click();
    assert.match(await history.textContent(), /reject/i);
    assert.equal(await checklist.innerText(), originalChecklist);

    await preview(page, reversal);
    const forecast = page.locator('#impact-preview');
    assert.match(await forecast.innerText(), /Remove[\s\S]*payments/i);
    assert.doesNotMatch(await forecast.innerText(), /New question/);
    await forecast.locator('summary').click();
    assert.match(await forecast.locator('.confirmation-text').innerText(), /Outside scope: online payments/i);
    const review = await changes.innerText();
    assert.match(review, /conflict|contradict/i);
    assert.match(review, /Exclude online payments/i);
    const quotes = changes.getByRole('button');
    assert.equal(await quotes.count(), 2);
    await quotes.first().click();
    assert.equal(await page.locator('#evidence').innerText(), request);
    await quotes.last().click();
    assert.equal(await page.locator('#evidence').innerText(), reversal);
    assert.equal(await checklist.innerText(), originalChecklist);
    await page.locator('#approve-reply').click();
    assert.doesNotMatch(await checklist.innerText(), /payments/i);
    assert.match(await history.textContent(), /approv|accept/i);
    await reopen(page);
    assert.equal(await page.locator('#source').inputValue(), request);
    const approvedHistory = await history.textContent();
    assert.match(approvedHistory, /reject/i);
    assert.match(approvedHistory, /approv|accept/i);
    await page.locator('#reply').fill(reversal);
    await page.locator('#preview-reply').click();
    await page.locator('#status').filter({hasText:/previously reviewed|already/i}).waitFor();
    assert.equal(await history.textContent(), approvedHistory);
    assert.equal(await page.locator('#approve-reply').isVisible(), false);

    const questions = page.locator('#questions textarea');
    const questionValues = () => questions.evaluateAll(fields => fields.map(field => field.value));
    const before = await questionValues();
    const deadlineIndex = before.findIndex(question => /delivery date/i.test(question));
    assert.ok(deadlineIndex >= 0, 'Missing deadline is an actionable decision');
    const impact = page.locator('#questions .question-impact');
    const impactsBefore = await impact.allTextContents();
    assert.match(impactsBefore[deadlineIndex], /budget|hosting|deployment/i);
    await page.locator('#questions .answer-question').nth(deadlineIndex).click();
    await preview(page, 'Launch by May 20.');
    assert.ok((await forecast.innerText()).includes(before[deadlineIndex]));
    assert.match(await forecast.innerText(), /Priority/);
    await page.locator('#approve-reply').click();
    const after = await questionValues();
    assert.ok(!after.includes(before[deadlineIndex]), 'Resolved deadline leaves the open queue');
    assert.notDeepEqual(after, before.filter(question => question !== before[deadlineIndex]), 'Remaining decision queue is recomputed');
    await reopen(page);
    assert.deepEqual(await questionValues(), after);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    if (offline) assert.deepEqual(requests, []);
    console.log('Round 3 guest revision workflow passed at ' + width + 'px (' + (offline ? 'offline file' : 'HTTP') + ').');
  } finally {
    await context.close();
  }
}

try {
  browser = await chromium.launch(process.env.BROWSER_PATH ? {executablePath:process.env.BROWSER_PATH} : {});
  for (const offline of (process.env.RELEASE_URL ? [false] : [false, true])) {
    for (const width of [1440, 390]) await exercise(width, offline);
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}



