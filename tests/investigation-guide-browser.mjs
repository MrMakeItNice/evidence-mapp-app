import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.GUIDE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.GUIDE_PLAYWRIGHT_MODULE).href:'playwright');
const original=await readFile(new URL('../first-investigation-guide.html',import.meta.url),'utf8');
const baseline=new Map(),browser=await chromium.launch();
try {
  for(const mode of ['old-off','new-off','new-on'])for(const width of [320,768,1280]) {
    const enabled=mode==='new-on',context=await browser.newContext({javaScriptEnabled:enabled,viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[];let documents=0;
    const html=mode==='old-off'?original.replace(/<noscript>[\s\S]*?<\/noscript>/g,''):original;
    assert.ok(mode!=='old-off'||html!==original);page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin==='https://guide.example'&&u.pathname==='/first-investigation-guide.html'){documents++;return route.fulfill({contentType:'text/html',body:html});}
      if(u.href==='https://egymonuments.gov.eg/en/monuments/the-great-pyramid/')return route.fulfill({contentType:'text/html',body:'<h1>Isolated ministry record</h1>'});
      if(u.origin==='https://guide.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:'<h1>Isolated Giza search</h1>'});
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://guide.example/first-investigation-guide.html?step=3&keep=fixture');
    if(mode==='old-off') {
      assert.equal(await page.locator('#story').textContent(),'');assert.equal(await page.locator('#next').isVisible(),true,'baseline exposes inactive next button');
      await page.locator('#next').press('Enter');assert.equal(await page.locator('#story').textContent(),'','inactive control cannot render instructions');
    } else if(!enabled) {
      assert.equal(await page.getByRole('heading',{name:'The walkthrough needs JavaScript',exact:true}).isVisible(),true);
      for(const selector of ['.skip-guide','#guideStatus','#progress','#story','#back','#next'])assert.equal(await page.locator(selector).isVisible(),false,'hide inactive '+selector);
      const source = page.getByRole('link', {name: 'Read Egypt’s ministry record for the Great Pyramid', exact: true});
      assert.ok(await page.getByRole('heading', {name: 'Trace a casing stone to Giza'}).isVisible());
      for (let tab = 0; tab < 8; tab++) {
        await page.keyboard.press('Tab');
        if (await source.evaluate(link => link === document.activeElement)) break;
      }
      assert.ok(await source.evaluate(link => link === document.activeElement && link.matches(':focus-visible')));
      const jump=page.getByRole('link',{name:'Browse research links',exact:true});
      const r=await jump.boundingBox();assert.ok(r.height>=44&&r.x>=0&&r.x+r.width<=width,'fallback action fits at 44px');
      for(let tab=0;tab<8;tab++){await page.keyboard.press('Tab');if(await jump.evaluate(el=>el===document.activeElement))break;}
      assert.equal(await jump.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      await page.keyboard.press('Tab');
      const check = page.getByText('Compare your answer with the ministry record', {exact: true});
      const answer = page.locator('.source-check p');
      assert.ok(await check.evaluate(el => el === document.activeElement && el.matches(':focus-visible')));
      assert.equal(await answer.isVisible(), false);
      await page.keyboard.press('Enter');
      assert.ok(await answer.isVisible());
      assert.match(await answer.innerText(), /Turah and arrived by ship/);
      await page.keyboard.press('Space');
      assert.equal(await answer.isVisible(), false);
      assert.equal(context.pages().length, 1);
      await page.keyboard.press('Shift+Tab');
      assert.ok(await jump.evaluate(el => el === document.activeElement));
      await page.keyboard.press('Enter');assert.equal(new URL(page.url()).hash,'#guide-resources');
      assert.equal(await page.locator('#guide-resources').evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
      assert.equal(nodes.filter(n=>!n.ignored&&n.role?.value==='region'&&n.name?.value==='Research destinations').length,1);
      assert.equal(nodes.filter(n=>!n.ignored&&n.role?.value==='button').length,0);
      assert.equal(await page.locator('#guide-resources a').count(),6);assert.equal(documents,1,'jump does not reload');
      assert.equal(new URL(page.url()).searchParams.get('step'),'3');assert.equal(new URL(page.url()).searchParams.get('keep'),'fixture');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
      await page.keyboard.press('Tab');assert.equal(await page.locator('#guide-resources a').first().evaluate(el=>el===document.activeElement),true);
      await page.keyboard.press('Enter');await page.waitForURL('https://guide.example/global-search.html?q=Giza');
      assert.equal(await page.getByRole('heading',{name:'Isolated Giza search'}).isVisible(),true,'native links work without guide scripts');
      await page.goBack();
      await source.press('Enter');
      await page.waitForURL('https://egymonuments.gov.eg/en/monuments/the-great-pyramid/');
      assert.ok(await page.getByRole('heading', {name: 'Isolated ministry record'}).isVisible());
      console.log('PASS: script-free source exercise and keyboard navigation at ' + width + 'px');
    } else {
      assert.equal(await page.locator('#guide-script-help').count(),0);assert.match(await page.locator('#guideStatus').textContent(),/^Step 3 of 5:/);
      await page.locator('#next').press('Enter');assert.match(await page.locator('#guideStatus').textContent(),/^Step 4 of 5:/);
      assert.equal(await page.locator('#step-heading').evaluate(el=>el===document.activeElement),true);
      assert.equal(await page.getByRole('link',{name:'Browse research links'}).count(),0);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: nine old-disabled/new-disabled/new-enabled guide cases at 320/768/1280px reproduce empty paper/inactive Next, verify honest fallback and hidden inactive controls, native 44px Tab/Enter jump to a named source region, exact same-tab Giza navigation without scripts, retained URL/no jump reload/no overflow/errors/unexpected requests, and normal scripted step restoration/Next/heading focus without fallback content.');
  const restore='const initialStep=new URL(location.href).searchParams.get("step");let n=/^[1-5]$/.test(initialStep||"")?Number(initialStep)-1:0;';
  const remember='const url=new URL(location.href);url.searchParams.set("step",String(n+1));history.replaceState(history.state,"",url);';
  for(const oldProgress of [true,false])for(const method of ['Enter','pointer'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[];let documents=0;
    const html=oldProgress?original.replace(restore,'let n=0;').replace(remember,''):original;assert.ok(!oldProgress||html!==original);
    context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin==='https://guide.example'&&u.pathname==='/first-investigation-guide.html'){documents++;return route.fulfill({contentType:'text/html',body:html});}
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://guide.example/first-investigation-guide.html?keep=fixture#retained');
    const length=await page.evaluate(()=>history.length);
    const activate=async id=>{if(method==='Enter')await page.locator('#'+id).press('Enter');else await page.locator('#'+id).click();};
    await activate('next');await activate('next');
    assert.match(await page.locator('#guideStatus').textContent(),/^Step 3 of 5:/);
    assert.equal(await page.locator('#step-heading').evaluate(el=>el===document.activeElement),true);
    assert.equal(documents,1,'changing steps does not fetch');assert.equal(await page.evaluate(()=>history.length),length,'steps do not add Back entries');
    const shared=page.url();await page.reload();
    assert.match(await page.locator('#guideStatus').textContent(),oldProgress?/^Step 1 of 5:/:/^Step 3 of 5:/,'reload reproduces baseline reset or restores progress');
    if(!oldProgress) {
      assert.equal(new URL(shared).searchParams.get('step'),'3');assert.equal(new URL(shared).searchParams.get('keep'),'fixture');assert.equal(new URL(shared).hash,'#retained');
      const child=await context.newPage();await child.goto(shared);
      assert.match(await child.locator('#guideStatus').textContent(),/^Step 3 of 5:/,'shared URL restores in a new page');
      assert.equal(await child.locator('#step-heading').evaluate(el=>el===document.activeElement),false,'opening a step link does not steal focus');await child.close();
      const skip=page.getByRole('link',{name:'Skip to current step',exact:true});await skip.press('Enter');
      assert.equal(new URL(page.url()).hash,'#story');assert.equal(new URL(page.url()).searchParams.get('step'),'3');
      await activate('next');assert.equal(new URL(page.url()).searchParams.get('step'),'4');assert.equal(new URL(page.url()).hash,'#story');
      await page.reload();assert.match(await page.locator('#guideStatus').textContent(),/^Step 4 of 5:/);
      await activate('back');assert.equal(new URL(page.url()).searchParams.get('step'),'3');
      await activate('next');await activate('next');await activate('next');
      assert.equal(new URL(page.url()).searchParams.get('step'),'1');assert.equal(await page.locator('#back').isDisabled(),true);
      await page.goBack();assert.match(await page.locator('#guideStatus').textContent(),/^Step 3 of 5:/,'Back restores the step before the skip fragment');
      assert.equal(await page.locator('#step-heading').evaluate(el=>el===document.activeElement),true);
      await page.goForward();assert.match(await page.locator('#guideStatus').textContent(),/^Step 1 of 5:/,'Forward restores the restarted step');
      const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
      const title=await page.locator('#step-heading').textContent();assert.equal(nodes.filter(n=>!n.ignored&&n.role?.value==='region'&&n.name?.value===title).length,1);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
    }
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 12 old/new guide-progress scenarios at 320/768/1280px use native Enter/pointer to reproduce reload reset, restore/share step 3 in a new page without focus theft, retain step through skip/reload, and update Previous/restart URLs. Native Back/Forward across the skip fragment restores the URL step. Existing params/hash, native named region, heading focus, history length and viewport fit preserved; no storage writes/API requests/page errors/unexpected requests.');
  for(const step of ['5','6'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:original}));
    await page.goto('https://guide.example/first-investigation-guide.html?step='+step);
    assert.match(await page.locator('#guideStatus').textContent(),step==='5'?/^Step 5 of 5:/:/^Step 1 of 5:/);
    assert.equal(await page.locator('#back').isDisabled(),step!=='5');assert.equal(await page.locator('#next').textContent(),step==='5'?'Start again ↺':'Next step →');
    assert.equal(await page.locator('#step-heading').evaluate(el=>el===document.activeElement),false);
    assert.deepEqual(errors,[]);await context.close();
  }
  console.log('PASS: six direct-link cases at 320/768/1280px render valid final-step/restart and invalid out-of-range/default-step controls without focus theft or errors.');
  const navGeometry=new Map(),navRule='header nav{display:flex;gap:25px;flex-wrap:wrap;flex:1}';
  for(const oldNav of [true,false]) {
    const page=await browser.newPage();
    const html=oldNav?original.replace(navRule,'').replace('<nav aria-label="Evidence Atlas">','').replace('</nav></header>','</header>'):original;
    await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:html}));
    const cdp=await page.context().newCDPSession(page);
    for(const width of [320,375,480,768,1280]) {
      await page.setViewportSize({width,height:900});await page.goto('https://guide.example/first-investigation-guide.html');
      const geometry=await page.locator('header,header a,main').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}));
      const {nodes}=await cdp.send('Accessibility.getFullAXTree');
      const navs=nodes.filter(n=>!n.ignored&&n.role?.value==='navigation');
      assert.equal(navs.length,oldNav?0:1,'site links expose exactly one native navigation landmark');
      if(oldNav)navGeometry.set(width,geometry);
      else {
        assert.equal(navs[0].name?.value,'Evidence Atlas');
        assert.equal(await page.getByRole('navigation',{name:'Evidence Atlas',exact:true}).getByRole('link').count(),4);
        assert.deepEqual(geometry,navGeometry.get(width),'landmark preserves header/link/main geometry at every width');
      }
    }
    await page.close();
  }
  console.log('PASS: native AX exposes exactly one Evidence Atlas navigation landmark with four links; header/link/main geometry matches ungrouped baseline at 320/375/480/768/1280px.');
  const headerPage=await browser.newPage();const headerErrors=[],headerUnexpected=[];
  const headerPaths=['/homepage-v2-preview.html','/global-search.html','/investigation-reader.html','/paper-trails.html'];
  headerPage.on('pageerror',error=>headerErrors.push(error.message));
  await headerPage.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin==='https://guide.example'&&u.pathname==='/first-investigation-guide.html')return route.fulfill({contentType:'text/html',body:original});
    if(u.origin==='https://guide.example'&&headerPaths.includes(u.pathname))return route.fulfill({contentType:'text/html',body:'<h1>Isolated Atlas destination</h1>'});
    if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
    headerUnexpected.push(u.href);return route.abort();
  });
  for(const width of [320,375,480,768,1280]) {
    await headerPage.setViewportSize({width,height:900});await headerPage.goto('https://guide.example/first-investigation-guide.html');
    const links=headerPage.locator('header a');assert.equal(await links.count(),4);
    const rects=await links.evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height,scroll:el.scrollWidth,client:el.clientWidth,href:new URL(el.href).pathname}}));
    assert.deepEqual(rects.map(r=>r.href),headerPaths);
    assert.ok(rects.every(r=>r.width>=44&&r.height>=44&&r.x>=0&&r.right<=width&&r.scroll<=r.client),'header targets fit viewport and labels');
    for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++) {const a=rects[i],b=rects[j];assert.ok(a.right<=b.x||b.right<=a.x||a.bottom<=b.y||b.bottom<=a.y,'header hit areas do not overlap');}
    await headerPage.keyboard.press('Tab');assert.equal(await headerPage.locator('.skip-guide').evaluate(el=>el===document.activeElement),true);
    for(let i=0;i<4;i++) {await headerPage.keyboard.press('Tab');assert.equal(await links.nth(i).evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'native header keyboard order and focus remain');}
    for(let i=0;i<4;i++) {
      await headerPage.goto('https://guide.example/first-investigation-guide.html');
      const link=headerPage.locator('header a').nth(i);
      // Activate inside the newly enlarged vertical area, near the upper edge.
      await link.click({position:{x:10,y:2}});
      assert.equal(headerPage.url(),'https://guide.example'+headerPaths[i]);
      assert.equal(await headerPage.getByRole('heading',{name:'Isolated Atlas destination'}).count(),1);
    }
  }
  assert.deepEqual(headerErrors,[]);assert.deepEqual(headerUnexpected,[]);await headerPage.close();
  console.log('PASS: four non-overlapping 44px header link targets and labels fit 320/375/480/768/1280px; native Tab order/focus and upper-edge pointer activation reach all four exact same-tab isolated destinations without errors/unexpected requests.');
  const sourceContext=await browser.newContext();const sourceErrors=[],sourceUnexpected=[];
  const sourceUrls=['https://egymonuments.gov.eg/','https://whc.unesco.org/en/list/86/'];
  sourceContext.on('page',page=>page.on('pageerror',error=>sourceErrors.push(error.message)));
  await sourceContext.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin==='https://guide.example'&&u.pathname==='/first-investigation-guide.html')return route.fulfill({contentType:'text/html',body:original});
    if(sourceUrls.includes(u.href))return route.fulfill({contentType:'text/html',body:'<h1>Isolated heritage source</h1>'});
    if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
    sourceUnexpected.push(u.href);return route.abort();
  });
  const sourcePage=await sourceContext.newPage(),sourceCdp=await sourceContext.newCDPSession(sourcePage);
  for(const width of [320,768,1280]) {
    await sourcePage.setViewportSize({width,height:900});await sourcePage.goto('https://guide.example/first-investigation-guide.html');
    await sourcePage.locator('#next').press('Enter');
    const status=await sourcePage.locator('#guideStatus').textContent(),story=await sourcePage.locator('#story').innerHTML();
    const hint=sourcePage.locator('#source-tab-note');assert.equal(await hint.textContent(),'External source links open in a new tab.');
    await hint.scrollIntoViewIfNeeded();const r=await hint.boundingBox();assert.ok(r.height>0&&r.x>=0&&r.x+r.width<=width,'visible warning fits viewport');
    const {nodes}=await sourceCdp.send('Accessibility.getFullAXTree');
    for(const href of sourceUrls) {
      const link=sourcePage.locator('.links a[href="'+href+'"]'),name=await link.textContent();
      assert.equal(nodes.find(n=>!n.ignored&&n.role?.value==='link'&&n.name?.value===name)?.description?.value,'External source links open in a new tab.','native accessible description gives advance notice');
      for(let tab=0;tab<12;tab++) {await sourcePage.keyboard.press('Tab');if(await link.evaluate(el=>el===document.activeElement))break;}
      assert.equal(await link.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      const opened=sourceContext.waitForEvent('page');await sourcePage.keyboard.press('Enter');const child=await opened;
      await child.waitForLoadState();assert.equal(child.url(),href);
      assert.equal(await child.getByRole('heading',{name:'Isolated heritage source'}).count(),1);
      assert.equal(await child.evaluate(()=>window.opener),null,'existing noopener protection remains');await child.close();
      assert.equal(sourcePage.url(),'https://guide.example/first-investigation-guide.html?step=2');
      assert.equal(await sourcePage.locator('#guideStatus').textContent(),status);assert.equal(await sourcePage.locator('#story').innerHTML(),story,'source opens preserve current step');
    }
    assert.equal(await sourcePage.locator('.links a:not([target="_blank"])').evaluateAll(links=>links.every(el=>!el.hasAttribute('aria-describedby')&&!el.hasAttribute('target'))),true,'internal links receive no new-tab description or target');
    assert.equal(await sourcePage.evaluate(()=>localStorage.length+sessionStorage.length),0);
  }
  assert.deepEqual(sourceErrors,[]);assert.deepEqual(sourceUnexpected,[]);await sourceContext.close();
  console.log('PASS: visible new-tab hint fits 320/768/1280px and describes exactly two external links in native AX; native Tab/Enter opens both exact isolated heritage URLs in new pages with null opener and preserved guide step. Internal links remain undescribed/same-tab; no storage/errors/unexpected requests.');
  const skipPage=await browser.newPage();const skipErrors=[],skipUnexpected=[];let documents=0;
  skipPage.on('pageerror',error=>skipErrors.push(error.message));
  await skipPage.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin==='https://guide.example'&&u.pathname==='/first-investigation-guide.html'){documents++;return route.fulfill({contentType:'text/html',body:original})}if(u.pathname==='/favicon.ico')return route.fulfill({status:204});skipUnexpected.push(u.href);return route.abort()});
  const skipCdp=await skipPage.context().newCDPSession(skipPage);
  for(const width of [320,375,480,768,1280]) {
    await skipPage.setViewportSize({width,height:900});await skipPage.goto('https://guide.example/first-investigation-guide.html');
    const skip=skipPage.getByRole('link',{name:'Skip to current step',exact:true});
    await skipPage.keyboard.press('Tab');
    assert.equal(await skip.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'first Tab reaches visible skip link');
    const r=await skip.boundingBox();assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=width&&r.height>=44,'focused skip fits viewport');
    const count=documents;
    for(let step=1;step<=5;step++) {
      const before=await skipPage.locator('#story').innerHTML(),status=await skipPage.locator('#guideStatus').textContent();
      await skip.press('Enter');
      assert.equal(new URL(skipPage.url()).hash,'#story');
      assert.equal(await skipPage.locator('#story').evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'native fragment focuses outlined step region');
      assert.equal(await skipPage.locator('#story').innerHTML(),before);assert.equal(await skipPage.locator('#guideStatus').textContent(),status,'skip does not change step');
      const {nodes}=await skipCdp.send('Accessibility.getFullAXTree');
      const headingText=await skipPage.locator('#story h2').textContent();
      assert.equal(nodes.filter(n=>!n.ignored&&n.role?.value==='region'&&n.name?.value===headingText).length,1,'region follows current heading');
      await skipPage.keyboard.press('Tab');
      assert.equal(await skipPage.evaluate(()=>document.activeElement.id),step===1?'next':'back','Tab resumes at first enabled step control');
      if(step>1)await skipPage.keyboard.press('Tab');
      await skipPage.keyboard.press('Enter');
    }
    assert.equal(documents,count,'repeated skip links do not reload the document');
    assert.match(await skipPage.locator('#guideStatus').textContent(),/^Step 1 of 5:/);
    assert.equal(await skipPage.evaluate(()=>localStorage.length+sessionStorage.length),0);
  }
  assert.deepEqual(skipErrors,[]);assert.deepEqual(skipUnexpected,[]);await skipPage.close();
  console.log('PASS: first-Tab skip link fits 320/375/480/768/1280px; repeated native Enter focuses the named current-step region, Tab resumes at enabled controls through all steps/restart, with unchanged step content/status, no reload/storage/errors/unexpected requests.');
  const wideBounds=new Map();
  const mobileRule='@media(max-width:480px){.controls{flex-direction:column}.controls button{min-height:44px}}';
  for(const oldLayout of [true,false]) {
    const page=await browser.newPage();const errors=[],unexpected=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin==='https://guide.example'&&u.pathname==='/first-investigation-guide.html')return route.fulfill({contentType:'text/html',body:oldLayout?original.replace(mobileRule,''):original});if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort()});
    for(const width of [320,375,480,481,768,1280]) {
      await page.setViewportSize({width,height:900});await page.goto('https://guide.example/first-investigation-guide.html');
      for(let step=1;step<=5;step++) {
        const layout=await page.locator('.controls').evaluate(el=>{
          const r=el.getBoundingClientRect();return {x:r.x,right:r.right,width:r.width,buttons:[...el.children].map(b=>{const r=b.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height,text:b.textContent,scroll:b.scrollWidth,client:b.clientWidth}})};
        });
        const [back,next]=layout.buttons;
        if(width<=480&&!oldLayout) {
          assert.ok(back.bottom<next.y,'Previous remains above Next');
          assert.ok(layout.buttons.every(b=>b.height>=44&&Math.abs(b.width-layout.width)<1&&b.x>=layout.x-1&&b.right<=layout.right+1&&b.scroll<=b.client),'mobile buttons are full width, at least 44px high and unclipped inside paper');
          assert.ok(layout.x>=0&&layout.right<=width,'controls fit viewport');
        } else assert.equal(back.y,next.y,'wide or baseline controls remain in one row');
        const key=width+':'+step;
        if(width>480) {if(oldLayout)wideBounds.set(key,layout);else assert.deepEqual(layout,wideBounds.get(key),'wide control layout is unchanged');}
        if(!oldLayout) {
          await page.locator('#next').click();
          assert.match(await page.locator('#guideStatus').textContent(),new RegExp('^Step '+(step===5?1:step+1)+' of 5:'));
          assert.equal(await page.locator('#story h2').evaluate(el=>el===document.activeElement),true,'pointer activation preserves heading focus');
        } else await page.locator('#next').press('Enter');
      }
      if(!oldLayout) {
        await page.locator('#next').click();await page.locator('#back').click();
        assert.match(await page.locator('#guideStatus').textContent(),/^Step 1 of 5:/);
      }
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await page.close();
  }
  console.log('PASS: full-width stacked 44px guide controls fit without clipped labels at 320/375/480px across five steps/restart; 481/768/1280px control geometry matches baseline. Native pointer Next/restart/Previous preserve status and heading focus without errors/unexpected requests.');
  for(const oldRing of [true,false]) {
    const page=await browser.newPage();const errors=[],unexpected=[];
    page.on('pageerror',error=>errors.push(error.message));
    const html=oldRing?original.replace('.paper button:focus-visible{outline-color:#973e32}',''):original;
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin==='https://guide.example'&&u.pathname==='/first-investigation-guide.html')return route.fulfill({contentType:'text/html',body:html});
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
      unexpected.push(u.href);return route.abort();
    });
    async function tabTo(id) {
      for(let i=0;i<9;i++) {
        await page.keyboard.press('Tab');
        if(await page.locator('#'+id).evaluate(el=>el===document.activeElement))return;
      }
      assert.fail('native Tab did not reach '+id);
    }
    async function checkRing(id) {
      const ring=await page.locator('#'+id).evaluate(el=>{
        const s=getComputedStyle(el),paper=getComputedStyle(el.closest('.paper'));
        const lum=c=>c.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
        const a=lum(s.outlineColor),b=lum(paper.backgroundColor);
        return {contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),visible:el.matches(':focus-visible'),width:s.outlineWidth,style:s.outlineStyle,offset:s.outlineOffset};
      });
      assert.equal(ring.visible,true);assert.equal(ring.width,'3px');assert.equal(ring.style,'solid');assert.equal(ring.offset,'3px');
      assert.ok(oldRing?ring.contrast<3:ring.contrast>=3,'external focus ring contrasts with surrounding paper');
    }
    for(const width of [320,375,480,768,1280]) {
      await page.setViewportSize({width,height:900});await page.goto('https://guide.example/first-investigation-guide.html');
      const snapshot=await page.locator('.paper,#back,#next').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}));
      if(oldRing)baseline.set(width,snapshot);else assert.deepEqual(snapshot,baseline.get(width),'ring color preserves geometry');
      assert.equal(await page.locator('#back').isDisabled(),true);
      for(let step=1;step<=5;step++) {
        assert.match(await page.locator('#guideStatus').textContent(),new RegExp('^Step '+step+' of 5:'));
        await tabTo('next');await checkRing('next');
        await page.keyboard.press(step===5?'Space':'Enter');
        assert.equal(await page.locator('#story h2').evaluate(el=>el===document.activeElement),true,'step changes focus the rendered heading');
      }
      assert.match(await page.locator('#guideStatus').textContent(),/^Step 1 of 5:/);
      await tabTo('next');await page.keyboard.press('Enter');
      await tabTo('back');await checkRing('back');await page.keyboard.press('Enter');
      assert.match(await page.locator('#guideStatus').textContent(),/^Step 1 of 5:/);assert.equal(await page.locator('#back').isDisabled(),true);
      assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await page.close();
  }
  console.log('PASS: native Tab/Enter/Space traverses five guide steps, restart and Previous with heading focus at 320/375/480/768/1280px. Old/new external button focus contrast crosses 3:1 while preserving 3px solid outline, 3px offset and geometry; no storage writes/errors/unexpected requests.');
} finally {await browser.close()}
