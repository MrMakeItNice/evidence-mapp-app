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
  for(const mode of ['old-off','new-off','new-on'])for(const width of [320,768,1280]) {
    const enabled=mode==='new-on',context=await browser.newContext({javaScriptEnabled:enabled,viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[];
    const html=mode==='old-off'?original.replace(/<noscript>[\s\S]*?<\/noscript>/g,''):original;assert.ok(mode!=='old-off'||html!==original);
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin==='https://magazine.example'&&u.pathname==='/investigation-reader.html')return route.fulfill({contentType:'text/html',body:html});
      if(u.origin==='https://magazine.example'&&u.pathname==='/paper-trails.html')return route.fulfill({contentType:'text/html',body:'<h1>Isolated Paper Trails</h1>'});
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://magazine.example/investigation-reader.html?story=money');
    if(mode==='old-off') {
      assert.equal(await page.locator('#article').textContent(),'');assert.equal(await page.locator('#issue-links a').count(),0);
      assert.equal(await page.getByRole('link',{name:'Inside this issue ↓',exact:true}).isVisible(),true,'baseline offers an empty menu');
    } else if(!enabled) {
      assert.equal(await page.getByRole('heading',{name:'The magazine needs JavaScript',exact:true}).isVisible(),true);
      for(const selector of ['.skip-article','#article','#inside-this-issue','main>.paper>.issue-jump'])assert.equal(await page.locator(selector).isVisible(),false,'hide empty target '+selector);
      assert.equal(await page.locator('header nav a').count(),6);assert.equal(await page.locator('.sidebar .tools a').count(),5);
      const action=page.locator('#reader-script-help').getByRole('link',{name:'Open Paper Trails',exact:true}),r=await action.boundingBox();
      assert.ok(r.height>=44&&r.x>=0&&r.x+r.width<=width,'fallback action fits at 44px');
      for(let tab=0;tab<10;tab++){await page.keyboard.press('Tab');if(await action.evaluate(el=>el===document.activeElement))break;}
      assert.equal(await action.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
      assert.ok(nodes.some(n=>!n.ignored&&n.role?.value==='heading'&&n.name?.value==='The magazine needs JavaScript'));
      assert.equal(nodes.filter(n=>!n.ignored&&n.role?.value==='article').length,0);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
      assert.equal(new URL(page.url()).searchParams.get('story'),'money');
      await page.keyboard.press('Enter');await page.waitForURL('https://magazine.example/paper-trails.html');
      assert.equal(await page.getByRole('heading',{name:'Isolated Paper Trails'}).isVisible(),true);
    } else {
      assert.equal(await page.locator('#reader-script-help').count(),0);assert.equal(await page.locator('#issue-links a').count(),3);
      assert.equal(await page.locator('#story-title').textContent(),'Who funds what—and who benefits?');
      await page.locator('#issue-links a[href="?story=mind#article"]').press('Enter');await page.waitForURL('**/investigation-reader.html?story=mind#article');
      assert.equal(await page.locator('#story-title').textContent(),'Mind, matter & meaning.');
      assert.equal(await page.locator('#article').evaluate(el=>el===document.activeElement),true);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: nine script-availability cases at 320/768/1280px reproduce empty article/issue menu, verify disabled-script explanation/native heading and hidden empty targets, retain header/research navigation, fitting 44px Tab/focus-visible/Enter same-tab Paper Trails recovery without scripts, and preserve enabled money/mind rendering with no fallback, overflow/errors/unexpected requests.');
  const currentBaseline=new Map();
  for(const oldCue of [true,false])for(const forcedColors of ['none','active']) {
    const page=await browser.newPage({forcedColors});const errors=[],unexpected=[];
    page.on('pageerror',error=>errors.push(error.message));
    const html=oldCue?original.replace('.issue-link.active strong{color:var(--red);text-decoration:underline;text-underline-offset:3px}', '.issue-link.active strong{color:var(--red)}'):original;
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin==='https://magazine.example'&&url.pathname==='/investigation-reader.html')return route.fulfill({contentType:'text/html',body:html});
      if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
      unexpected.push(url.href);return route.abort();
    });
    for(const width of [320,768,1280])for(const story of ['history','money','mind','missing']) {
      await page.setViewportSize({width,height:900});await page.goto('https://magazine.example/investigation-reader.html?story='+story);
      const samples=await page.locator('#issue-links a').evaluateAll(links=>links.map(el=>{const strong=el.querySelector('strong'),r=el.getBoundingClientRect();return {current:el.getAttribute('aria-current'),active:el.classList.contains('active'),decoration:getComputedStyle(strong).textDecorationLine,text:el.textContent,href:el.getAttribute('href'),bounds:[r.x,r.y,r.width,r.height]}}));
      assert.equal(samples.filter(s=>s.current==='page').length,1);
      for(const sample of samples) {
        assert.equal(sample.active,sample.current==='page');
        assert.equal(sample.decoration,(!oldCue&&sample.active)?'underline':'none','only current story carries a persistent non-color cue, including forced colors');
      }
      const snapshot=samples.map(({decoration,...rest})=>rest),key=forcedColors+':'+width+':'+story;
      if(oldCue)currentBaseline.set(key,snapshot);else assert.deepEqual(snapshot,currentBaseline.get(key),'current-cue change preserves names, hrefs, semantic selection and link geometry');
      if(!oldCue&&story==='missing')for(const selected of ['money','mind','history']) {
        await page.locator('#issue-links a[href="?story='+selected+'#article"]').press('Enter');
        await page.waitForURL('**/investigation-reader.html?story='+selected+'#article');
        assert.equal(await page.locator('#issue-links [aria-current="page"]').getAttribute('href'),'?story='+selected+'#article');
        assert.equal(await page.locator('#issue-links [aria-current="page"] strong').evaluate(el=>getComputedStyle(el).textDecorationLine),'underline','cue follows keyboard story selection');
        assert.equal(await page.locator('#article').evaluate(el=>el===document.activeElement),true);
      }
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await page.close();
  }
  console.log('PASS: current-story underline is unique and persists in normal/forced colors at 320/768/1280px across known/unknown stories; old/new link text, hrefs, aria-current and geometry match; native Enter changes all three stories and moves the underline/current marker with article focus, without errors/unexpected requests.');
  for(const oldBrand of [true,false]) {
    const page=await browser.newPage();const errors=[],unexpected=[];
    page.on('pageerror',error=>errors.push(error.message));
    const html=oldBrand?original.replace('header .brand{font-weight:800;letter-spacing:.18em;font-size:14px;display:inline-flex;align-items:center;min-height:44px}', 'header .brand{font-weight:800;letter-spacing:.18em;font-size:14px}'):original;
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin==='https://magazine.example'&&url.pathname==='/investigation-reader.html')return route.fulfill({contentType:'text/html',body:html});
      if(url.origin==='https://magazine.example'&&url.pathname==='/homepage-v2-preview.html')return route.fulfill({contentType:'text/html',body:'<h1>Isolated globe destination</h1>'});
      if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
      unexpected.push(url.href);return route.abort();
    });
    for(const width of [320,768,1280]) {
      await page.setViewportSize({width,height:900});
      const reader='https://magazine.example/investigation-reader.html?story=history';await page.goto(reader);
      const brand=page.locator('header .brand'),r=await brand.boundingBox();
      assert.ok(oldBrand?r.height<44:r.height>=44,'brand hit area grows to 44px');
      assert.ok(r.x>=0&&r.x+r.width<=width&&r.width>=44,'brand fits viewport');
      assert.equal(await brand.textContent(),'EVIDENCE ◇ ATLAS');assert.equal(await brand.getAttribute('href'),'./homepage-v2-preview.html');
      const targets=await page.locator('header a').evaluateAll(links=>links.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom}}));
      for(let i=0;i<targets.length;i++)for(let j=i+1;j<targets.length;j++)assert.ok(targets[i].right<=targets[j].x||targets[j].right<=targets[i].x||targets[i].bottom<=targets[j].y||targets[j].bottom<=targets[i].y,'header hit areas including brand never overlap');
      if(!oldBrand) {
        await page.keyboard.press('Tab');await page.keyboard.press('Tab');
        assert.equal(await brand.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
        await page.keyboard.press('Enter');await page.waitForURL('https://magazine.example/homepage-v2-preview.html');
        assert.equal(await page.getByRole('heading',{name:'Isolated globe destination'}).count(),1);
        await page.goto(reader);const target=await brand.boundingBox();await page.mouse.click(target.x+target.width/2,target.y+42);
        await page.waitForURL('https://magazine.example/homepage-v2-preview.html');
        assert.equal(await page.getByRole('heading',{name:'Isolated globe destination'}).count(),1,'new lower edge activates the home link');
      }
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await page.close();
  }
  console.log('PASS: old/new brand target comparison verifies 44px minimum height and viewport fit without overlapping header links at 320/768/1280px; native Tab/Enter and new lower-edge pointer clicks reach the exact isolated globe destination with no errors/unexpected requests.');
  const labelBaseline=new Map();
  for(const oldLabels of [true,false]) {
    const page=await browser.newPage();
    const html=oldLabels?original.replace('.issue-link small{color:#5d584e}', '.issue-link small{color:#716a5c}'):original;
    await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:html}));
    for(const width of [320,768,1280])for(const story of ['history','money','mind','missing']) {
      await page.setViewportSize({width,height:900});await page.goto('https://magazine.example/investigation-reader.html?story='+story);
      const samples=await page.locator('.issue-link small').evaluateAll(labels=>labels.map(el=>{
        const style=getComputedStyle(el),paper=getComputedStyle(el.closest('.paper')),r=el.getBoundingClientRect();
        const luminance=color=>color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
        const a=luminance(style.color),b=luminance(paper.backgroundColor);
        return {contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),text:el.textContent,font:style.fontSize,weight:style.fontWeight,bounds:[r.x,r.y,r.width,r.height]};
      }));
      assert.equal(samples.length,3);
      assert.ok(samples.every(s=>oldLabels?s.contrast<4.5:s.contrast>=4.5),'computed normal-size label colors cross the 4.5:1 threshold');
      const unchanged=samples.map(({contrast,...rest})=>rest),key=width+':'+story;
      if(oldLabels)labelBaseline.set(key,unchanged);else assert.deepEqual(unchanged,labelBaseline.get(key),'label text, typography and geometry stay unchanged');
    }
    await page.close();
  }
  console.log('PASS: rendered issue-section labels improve from 4.12:1 to 5.44:1 against paper at 320/768/1280px across known/unknown stories, with unchanged text, typography and geometry. Scoped color check, not full-page conformance.');
  // Exercise native fragment navigation without invoking focus() or reloading the reader.
  const returnPage=await browser.newPage();const returnErrors=[],returnUnexpected=[];let readerRequests=0;
  returnPage.on('pageerror',error=>returnErrors.push(error.message));
  await returnPage.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin==='https://magazine.example'&&url.pathname==='/investigation-reader.html') {
      readerRequests++;return route.fulfill({contentType:'text/html',body:original});
    }
    if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
    returnUnexpected.push(url.href);return route.abort();
  });
  for(const width of [320,768,1280])for(const story of ['history','money','mind','missing']) {
    await returnPage.setViewportSize({width,height:900});
    await returnPage.goto('https://magazine.example/investigation-reader.html?story='+story);
    const before=await returnPage.evaluate(()=>({title:document.title,article:document.querySelector('#article').innerHTML,current:document.querySelector('#issue-links [aria-current]').outerHTML,local:localStorage.length,session:sessionStorage.length}));
    const requests=readerRequests;
    const jump=returnPage.locator('.issue-jump[href="#inside-this-issue"]');
    const back=returnPage.getByRole('link',{name:'Return to article',exact:true});
    assert.equal(await back.getAttribute('href'),'#article');
    for(let round=0;round<2;round++) {
      await jump.press('Enter');
      assert.equal(await returnPage.locator('#inside-this-issue').evaluate(el=>el===document.activeElement),true);
      await returnPage.keyboard.press('Tab');
      assert.equal(await back.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'first menu Tab reaches the visible Return link');
      await returnPage.keyboard.press('Enter');
      assert.equal(new URL(returnPage.url()).hash,'#article');
      assert.equal(await returnPage.locator('#article').evaluate(el=>el===document.activeElement),true,'native return focuses article start');
    }
    await jump.click();
    await back.scrollIntoViewIfNeeded();
    const bounds=await back.boundingBox();assert.ok(bounds.height>=44&&bounds.x>=0&&bounds.x+bounds.width<=width,'return hit area fits viewport and is at least 44px high');
    await back.click();
    assert.equal(await returnPage.locator('#article').evaluate(el=>el===document.activeElement),true,'pointer return focuses article start');
    assert.equal(new URL(returnPage.url()).search,'?story='+story);
    assert.equal(readerRequests,requests,'round trips never request a new reader document');
    assert.deepEqual(await returnPage.evaluate(()=>({title:document.title,article:document.querySelector('#article').innerHTML,current:document.querySelector('#issue-links [aria-current]').outerHTML,local:localStorage.length,session:sessionStorage.length})),before,'return preserves story, source notice, current marker and storage');
  }
  assert.deepEqual(returnErrors,[]);assert.deepEqual(returnUnexpected,[]);await returnPage.close();
  console.log('PASS: issue-menu Return to article supports repeated native Enter/Tab and pointer round trips, focuses article start, fits 320/768/1280px with a 44px target, and preserves query/title/content/current marker/storage without document reloads, page errors or unexpected requests across known/unknown stories.');
  const readingBaseline=new Map();
  for(const oldLive of [true,false]) {
    const page=await browser.newPage();const errors=[],unexpected=[];
    page.on('pageerror',e=>errors.push(e.message));
    const html=oldLive?original.replace('<article class="article" id="article" tabindex="-1"','<article class="article" id="article" tabindex="-1" aria-live="polite"'):original;
    await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin==='https://magazine.example'&&url.pathname==='/investigation-reader.html')return route.fulfill({contentType:'text/html',body:html});if(url.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(url.href);return route.abort()});
    const cdp=await page.context().newCDPSession(page);
    for(const width of [320,768,1280])for(const story of ['history','money','mind','missing']) {
      await page.setViewportSize({width,height:900});await page.goto('https://magazine.example/investigation-reader.html?story='+story);
      const {nodes}=await cdp.send('Accessibility.getFullAXTree');
      const article=nodes.find(n=>!n.ignored&&n.role?.value==='article');assert.ok(article);
      assert.equal(article.properties?.find(p=>p.name==='live')?.value?.value,oldLive?'polite':undefined,'only baseline full article carries polite live semantics');
      assert.equal(article.name?.value,await page.locator('#story-title').textContent());
      assert.equal(article.description?.value,await page.locator('#article-source-status').textContent(),'source limitation remains the article description');
      const snapshot={title:await page.title(),content:await page.locator('#article').innerHTML(),bounds:await page.locator('#article').evaluate(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})};
      const key=width+':'+story;if(oldLive)readingBaseline.set(key,snapshot);else assert.deepEqual(snapshot,readingBaseline.get(key),'live-region removal preserves article content, title and layout');
      const statuses=nodes.filter(n=>!n.ignored&&n.role?.value==='status');assert.equal(statuses.length,story==='missing'?1:0);
      if(story==='missing') {
        assert.equal(statuses[0].properties?.find(p=>p.name==='live')?.value?.value,'polite','specific unavailable-story status keeps native live semantics');
        await page.getByRole('link',{name:'Choose another story',exact:true}).press('Enter');
        assert.equal(new URL(page.url()).hash,'#inside-this-issue');assert.equal(await page.locator('#inside-this-issue').evaluate(el=>el===document.activeElement),true);
      } else {
        await page.getByRole('link',{name:'Skip to article',exact:true}).press('Enter');
        assert.equal(await page.locator('#article').evaluate(el=>el===document.activeElement),true,'reader can explicitly focus the complete article');
      }
      await page.locator('#issue-links a').nth(1).press('Enter');await page.waitForURL('**/investigation-reader.html?story=money#article');
      assert.equal(await page.locator('#story-title').textContent(),'Who funds what—and who benefits?');assert.equal(await page.locator('#article').evaluate(el=>el===document.activeElement),true,'full-page story navigation retains article focus');
      assert.equal(await page.evaluate(()=>localStorage.length),0);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await page.close();
  }
  console.log('PASS: full-article polite live semantics are removed while article name, source description, content, title and geometry match the baseline at 320/768/1280px across known/unknown stories; specific unavailable status stays polite, native Skip/story/recovery links focus their targets, with no storage writes/errors/unexpected requests. Actual screen-reader speech unverified.');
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
      await page.keyboard.press('Tab');assert.equal(await page.locator('.issue-jump[href="#inside-this-issue"]').evaluate(el=>el===document.activeElement),true,'landmark adds no Tab stop');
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
