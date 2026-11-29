import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.MAGAZINE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.MAGAZINE_PLAYWRIGHT_MODULE).href:'playwright');
const original=await readFile(new URL('../investigation-reader.html',import.meta.url),'utf8');
const paths=['/homepage-v2-preview.html','/global-search.html','/discover.html','/paper-trails.html','/connection-explorer.html','/index.html?workspace=1'];
const labels=['Globe','Global Search','Case Files','Paper Trails','Connections','Workspace'];
const baselineBounds=new Map();
const browser=await chromium.launch();
try {
  for(const baseline of [true,false]) {
    const page=await browser.newPage();const errors=[],unexpected=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin==='https://magazine.example'&&url.pathname==='/investigation-reader.html')return route.fulfill({contentType:'text/html',body:baseline?original.replace('<nav aria-label="Evidence Atlas">','<nav>'):original});
      if(url.origin==='https://magazine.example'&&paths.includes(url.pathname+url.search))return route.fulfill({contentType:'text/html',body:'<h1>Isolated navigation destination</h1>'});
      if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
      unexpected.push(url.href);return route.abort();
    });
    const cdp=await page.context().newCDPSession(page);
    for(const width of [320,768,1280])for(const story of ['history','money','mind']) {
      await page.setViewportSize({width,height:900});
      const reader='https://magazine.example/investigation-reader.html?story='+story;
      await page.goto(reader);
      const {nodes}=await cdp.send('Accessibility.getFullAXTree');
      assert.deepEqual(nodes.filter(n=>!n.ignored&&n.role?.value==='navigation').map(n=>n.name?.value),[baseline?'':'Evidence Atlas','Inside this issue']);
      const site=page.locator('header nav');
      assert.deepEqual(await site.getByRole('link').allTextContents(),labels);
      const bounds=await page.locator('header nav,header nav a,.paper').evaluateAll(elements=>elements.map(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}));
      const key=width+':'+story;if(baseline)baselineBounds.set(key,bounds);else assert.deepEqual(bounds,baselineBounds.get(key),'naming does not change layout');
      await page.keyboard.press('Tab');assert.equal(await page.locator('.skip-article').evaluate(el=>el===document.activeElement),true);
      await page.keyboard.press('Tab');assert.equal(await page.locator('header .brand').evaluate(el=>el===document.activeElement),true);
      for(let i=0;i<labels.length;i++) {
        await page.keyboard.press('Tab');const link=site.getByRole('link').nth(i);
        assert.equal(await link.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'native header order retains keyboard focus');
        assert.equal(await link.getAttribute('href'),'.'+paths[i]);
      }
      await page.keyboard.press('Tab');assert.equal(await page.locator('.issue-jump').evaluate(el=>el===document.activeElement),true,'landmark adds no Tab stop');
      assert.equal(await page.evaluate(()=>localStorage.length),0);
      if(!baseline&&story==='history')for(let i=0;i<paths.length;i++) {
        await page.goto(reader);await page.locator('header nav a').nth(i).press('Enter');
        await page.waitForURL('https://magazine.example'+paths[i]);
        assert.equal(await page.getByRole('heading',{name:'Isolated navigation destination'}).count(),1,'Enter reaches exact isolated site destination');
      }
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await page.close();
    console.log('PASS: '+(baseline?'baseline unnamed':'named Evidence Atlas')+' site navigation and separate Inside this issue landmark; native Tab order, layout equality and no storage writes/page errors/unexpected requests at 320/768/1280px across three stories.'+(baseline?'':' All six site destinations reached by native Enter at each width.'));
  }
} finally {await browser.close()}
