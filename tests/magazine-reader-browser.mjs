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
  for(const oldTargets of [true,false]) {
    const page=await browser.newPage({viewport:{width:1280,height:900}});
    const html=oldTargets?original.replace('header nav a{color:#b8d3d6;display:inline-flex;align-items:center;min-width:44px;min-height:44px}','header nav a{color:#b8d3d6}@media(max-width:800px){header nav a{display:inline-flex;align-items:center;min-height:44px}}'):original;
    await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:html}));
    await page.goto('https://magazine.example/investigation-reader.html?story=history');
    const heights=await page.locator('header nav a').evaluateAll(links=>links.map(link=>link.getBoundingClientRect().height));
    assert.equal(heights.every(h=>oldTargets?h<44:h>=44),true,'desktop CSS comparison measures prior short targets and enlarged targets');
    await page.close();
  }
  console.log('PASS: isolated old/new CSS comparison measures desktop header link heights below 44px before the fix and at least 44px after it.');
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
      const targets=await site.getByRole('link').evaluateAll(links=>links.map(link=>{const r=link.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height}}));
      assert.ok(targets.every(r=>r.w>=44&&r.h>=44&&r.x>=0&&r.right<=width),'all header targets fit with at least 44px dimensions');
      for(let i=0;i<targets.length;i++)for(let j=i+1;j<targets.length;j++)assert.ok(targets[i].right<=targets[j].x||targets[j].right<=targets[i].x||targets[i].bottom<=targets[j].y||targets[j].bottom<=targets[i].y,'header hit areas do not overlap');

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
        await page.goto(reader);const target=await page.locator('header nav a').nth(i).boundingBox();
        await page.mouse.click(target.x+target.width/2,target.y+42);await page.waitForURL('https://magazine.example'+paths[i]);
        assert.equal(await page.getByRole('heading',{name:'Isolated navigation destination'}).count(),1,'lower-edge pointer activation reaches the same exact destination');

      }
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await page.close();
    console.log('PASS: '+(baseline?'baseline unnamed':'named Evidence Atlas')+' site navigation and separate Inside this issue landmark; native Tab order, layout equality and no storage writes/page errors/unexpected requests at 320/768/1280px across three stories.'+(baseline?'':' All six site destinations reached by native Enter and lower-edge pointer clicks with non-overlapping 44px targets at each width.'));
  }
} finally {await browser.close()}
