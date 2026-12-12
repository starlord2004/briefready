import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{});
const start=process.env.RELEASE_URL||new URL('../Start.html',import.meta.url).href;
try {
  await Promise.all([[320,568],[390,844],[941,680],[1093,614],[1366,768],[1440,900]].map(async ([width,height])=>{
    const page=await browser.newPage({viewport:{width,height},hasTouch:width<1000,isMobile:width<1000});
    page.setDefaultTimeout(18000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const press=loc=>width<1000?loc.tap():loc.click();
    const atStart=async()=>{
      await page.locator('#workspace-main').waitFor();
      await page.evaluate(()=>document.fonts.ready);
      await page.waitForTimeout(450);
      const metrics=await page.evaluate(()=>[scrollY,...Array.from(document.querySelectorAll('.panel > .pad'),el=>el.scrollTop),
        document.documentElement.scrollWidth>innerWidth,document.querySelector('#review-shortcut').getBoundingClientRect().bottom>innerHeight]);
      assert.deepEqual(metrics,[0,0,0,0,false,false],'Unexpected entry position at '+width+'px: '+metrics);
    };
    await page.goto(start);
    await press(page.getByRole('link',{name:'Sign in',exact:true}));
    await press(page.locator('#demo-open'));
    await page.locator('#revision-review').waitFor();
    await atStart();
    assert.match(await page.locator('#privacy-notice').innerText(),/Demo saves/);
    assert.match(await page.locator('#analyze').innerText(),/Review pending/);
    await press(page.locator('#analyze'));
    assert.equal(await page.evaluate(()=>document.activeElement.id),'revision-review');
    await press(page.locator('#review-shortcut'));
    const y=await page.locator('#revision-review').evaluate(el=>el.getBoundingClientRect().top);
    assert.ok(y>=0 && y<height-90,'Review unreachable at '+width+'px: '+y);
    await press(page.locator('#account-open'));
    await press(page.locator('#guest-return'));
    await atStart();
    await press(page.locator('#history'));
    await press(page.getByRole('button',{name:'Open',exact:true}));
    await atStart();
    assert.deepEqual(errors,[]);
    console.log(width,height,'demo, explicit review, profile return and saved project passed');
    await page.close();
  }));
}finally{await browser.close();}
