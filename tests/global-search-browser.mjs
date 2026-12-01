import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.SEARCH_PLAYWRIGHT_MODULE?pathToFileURL(process.env.SEARCH_PLAYWRIGHT_MODULE).href:'playwright');
const original=await readFile(new URL('../global-search.html',import.meta.url),'utf8');
const records=['Giza','Alpha','Beta','Gamma'].map((title,i)=>({id:String(i+1),title,summary:title+' archive record'}));
const browser=await chromium.launch();
try {
  const queryTitleCode="document.title=clean?clean+' · Search · Evidence Atlas':'Global Intelligence Search · Evidence Atlas';";
  for(const oldTitle of [true,false])for(const method of ['Enter','pointer'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[],sent=[],held=[];let documents=0,archives=0;
    const initial='Alpha <img src=x> & "Ω🙂"',baseTitle='Global Intelligence Search · Evidence Atlas',expected=term=>!oldTitle&&term?term+' · Search · Evidence Atlas':baseTitle;
    const html=oldTitle?original.replace(queryTitleCode,''):original;assert.ok(!oldTitle||html!==original);page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html'){documents++;return route.fulfill({contentType:'text/html',body:html});}
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){archives++;return json([{id:1,title:'Beta fixture'}]);}
      const provider=u.hostname==='api.openalex.org'?'OpenAlex':u.hostname==='api.crossref.org'?'Crossref':null;
      if(provider){const term=u.searchParams.get(provider==='OpenAlex'?'search':'query');sent.push(term);const reply=()=>json(provider==='OpenAlex'?{results:[]}:{message:{items:[]}});if(term===initial)return new Promise(resolve=>held.push(()=>resolve(reply())));return reply();}
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?q='+encodeURIComponent(initial)+'&keep=test');await page.waitForFunction(()=>document.querySelector('#q').value.includes('Alpha'));
    const input=page.locator('#q');assert.equal(await page.title(),expected(initial));assert.equal(await input.inputValue(),initial);assert.equal(await page.locator('title img').count(),0,'query markup stays text');
    await input.fill('unsubmitted edit');assert.equal(await page.title(),expected(initial),'editing does not relabel submitted results');
    await input.fill('  Beta  ');if(method==='Enter')await input.press('Enter');else await page.getByRole('button',{name:'Search intelligence ↗',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#live-status').textContent.startsWith('0 records returned'));
    assert.equal(await page.title(),expected('Beta'));assert.equal(new URL(page.url()).searchParams.get('q'),'Beta');assert.equal(new URL(page.url()).searchParams.get('keep'),'test');assert.equal(await input.inputValue(),'Beta');assert.equal(await page.locator('#results h3 a').textContent(),'Beta fixture');
    for(const release of held)release();await page.waitForLoadState('networkidle');assert.equal(await page.title(),expected('Beta'),'late previous query cannot overwrite current title');
    const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');assert.equal(nodes.find(n=>!n.ignored&&n.role?.value==='RootWebArea').name?.value,expected('Beta'),'native document name reflects submitted query');
    await input.fill('   ');if(method==='Enter')await input.press('Enter');else await page.getByRole('button',{name:'Search intelligence ↗',exact:true}).click();assert.equal(await page.title(),expected('Beta'));assert.equal(sent.length,4,'invalid whitespace sends no new request');
    const clear=page.getByRole('button',{name:'Clear search',exact:true});if(method==='Enter')await clear.press('Enter');else await clear.click();assert.equal(await page.title(),baseTitle);assert.equal(await input.evaluate(el=>el===document.activeElement),true);assert.equal(new URL(page.url()).searchParams.has('q'),false);
    const supplementary='🙂'.repeat(150);await input.fill(supplementary);await input.press('Enter');assert.equal(await page.title(),expected(supplementary));await input.press('Escape');assert.equal(await page.title(),baseTitle,'native empty-input clear resets title');
    assert.equal(sent.length,6);assert.equal(documents,1);assert.equal(archives,1);assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 12 old/new query-title scenarios at 320/768/1280px reproduce generic titles, then verify initial URL and native Enter/pointer submission expose the submitted query in document title/native AX name. Edits, invalid whitespace and late responses retain current title; explicit Clear/native Escape restore default. Markup stays inert, complete 300-unit supplementary text survives, and query/results/focus/request counts remain without overflow/storage/errors/unexpected requests.');
  const titleTargetCSS='.result h3 a{display:inline-block;min-width:44px;min-height:44px;max-width:100%;padding:10px 0;text-decoration:none}';
  for(const oldTargets of [true,false])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[];let archives=0,providers=0,documents=0;
    const html=oldTargets?original.replace(titleTargetCSS,'.result h3 a{text-decoration:none}'):original;assert.ok(!oldTargets||html!==original);
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html'){documents++;return route.fulfill({contentType:'text/html',body:html});}
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){archives++;return json([{id:'short',title:'A',summary:'fixture'},{id:'long',title:'W'.repeat(600),summary:'fixture'}]);}
      if(u.hostname==='api.openalex.org'){providers++;return json({results:[{id:'short',display_name:'S',doi:'https://source.example/short'},{id:'long',display_name:'W'.repeat(600),doi:'https://source.example/long'},{id:'unlinked',display_name:'Unlinked title',doi:'javascript:alert(1)'}]});}
      if(u.hostname==='api.crossref.org'){providers++;return json({message:{items:[]}});}
      if(u.hostname==='source.example')return route.fulfill({contentType:'text/html',body:'<h1>Isolated source destination</h1>'});
      if(u.origin==='https://search.example'&&u.pathname==='/paper-trails.html')return route.fulfill({contentType:'text/html',body:'<h1>Isolated archive destination</h1>'});
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?q=fixture&keep=test');await page.waitForFunction(()=>document.querySelectorAll('#results h3 a').length===2&&document.querySelectorAll('#live-results .result').length===3);
    const archive=page.locator('#results h3 a').first(),source=page.locator('#live-results h3 a').first();
    assert.equal(await archive.textContent(),'A');assert.equal(await archive.getAttribute('href'),'./paper-trails.html#case-short');
    assert.equal(await source.textContent(),'S ↗');assert.equal(await source.getAttribute('href'),'https://source.example/short');assert.equal(await source.getAttribute('rel'),'noopener noreferrer');
    const unlinked=page.locator('#live-results .result').nth(2);assert.equal(await unlinked.locator('a,button,[tabindex]').count(),0);assert.equal(await unlinked.locator('h3').textContent(),'Unlinked title');
    const style=await archive.evaluate(el=>({fontSize:getComputedStyle(el).fontSize,lineHeight:getComputedStyle(el).lineHeight,color:getComputedStyle(el).color}));assert.deepEqual(style,{fontSize:'18px',lineHeight:'24.3px',color:'rgb(168, 230, 203)'});
    if(oldTargets) {
      for(const link of [archive,source])assert.ok((await link.boundingBox()).height<44,'baseline short titles have undersized vertical targets');
      assert.ok((await archive.boundingBox()).width<44,'baseline one-character archive title is narrow');
    } else {
      for(const link of await page.locator('#results h3 a,#live-results h3 a').all()) {
        const b=await link.boundingBox();assert.ok(b.width>=44&&b.height>=44,'linked titles meet the enhanced target size');assert.ok(b.x>=0&&b.x+b.width<=width,'long and short title targets fit viewport');
      }
      for(const selector of ['#results h3 a','#live-results h3 a'])assert.ok((await page.locator(selector).nth(1).boundingBox()).height>60,'unbroken long titles wrap across lines');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
      // Click the new top padding, outside the text line, and verify the actual destination.
      await source.scrollIntoViewIfNeeded();const b=await source.boundingBox(),popupPromise=context.waitForEvent('page');await page.mouse.click(b.x+b.width/2,b.y+2);const popup=await popupPromise;await popup.waitForLoadState();assert.equal(popup.url(),'https://source.example/short');assert.equal(await popup.evaluate(()=>window.opener),null);assert.equal(await popup.getByRole('heading',{name:'Isolated source destination'}).isVisible(),true);await popup.close();
      const before=await page.locator('#results,#live-results,#archive-status,#live-status,#search-context').allTextContents();assert.equal(new URL(page.url()).searchParams.get('keep'),'test');assert.equal(await page.locator('#q').inputValue(),'fixture');
      await page.getByRole('link',{name:'Jump to published case matches',exact:true}).focus();await page.keyboard.press('Enter');await page.keyboard.press('Tab');assert.equal(await archive.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'native archive jump and Tab focus the title');
      assert.equal(await archive.evaluate(el=>getComputedStyle(el).outlineWidth),'3px');assert.deepEqual(await page.locator('#results,#live-results,#archive-status,#live-status,#search-context').allTextContents(),before);
      assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);await page.keyboard.press('Enter');await page.waitForURL('https://search.example/paper-trails.html#case-short');assert.equal(await page.getByRole('heading',{name:'Isolated archive destination'}).isVisible(),true);
    }
    assert.equal(documents,1);assert.equal(archives,1);assert.equal(providers,2);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 6 old/new title-target scenarios at 320/768/1280px reproduce short/narrow links, then verify 44px archive/scholarly targets, long unbroken title wrapping, unchanged typography/text/hrefs and unlinked headings. Actual top-padding pointer activation opens the exact isolated source with null opener; native archive jump/Tab/Enter opens the exact case with visible 3px focus, preserved query/context and no overflow/storage/errors/extra requests.');
  const returnMarkup='<a class="archive-jump return-search" href="#q">Back to search</a>';
  for(const oldReturn of [true,false])for(const method of ['Enter','pointer'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[],sent=[];let documents=0,archives=0;
    const html=oldReturn?original.replace(returnMarkup,''):original;assert.ok(!oldReturn||html!==original);
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html'){documents++;return route.fulfill({contentType:'text/html',body:html});}
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){archives++;return json(Array.from({length:85},(_,i)=>({id:i+1,title:'Fixture '+i})));}
      if(u.hostname==='api.openalex.org'){sent.push(u.searchParams.get('search'));return json({results:Array.from({length:16},(_,i)=>({id:'source-'+i,display_name:'Fixture scholarly '+i,doi:'https://doi.org/10.fixture/'+i}))});}
      if(u.hostname==='api.crossref.org'){sent.push(u.searchParams.get('query'));return json({message:{items:[]}});}
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?q=Fixture&keep=test');await page.waitForFunction(()=>document.querySelectorAll('#results h3 a').length===40&&document.querySelectorAll('#live-results h3 a').length===16);
    const back=page.getByRole('link',{name:'Back to search',exact:true}),input=page.locator('#q');
    if(oldReturn)assert.equal(await back.count(),0,'baseline has no return action at the end of results');
    else {
      assert.equal(await back.getAttribute('href'),'#q');const b=await back.boundingBox();assert.ok(b.height>=44&&b.x>=0&&b.x+b.width<=width);
      const before=await page.locator('#results,#live-results,#archive-status,#live-status,#search-context,#sources').allTextContents();
      await input.fill('unsubmitted edit');
      if(method==='Enter') {
        await page.locator('#sources a').last().focus();await page.keyboard.press('Tab');assert.equal(await back.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'last provider is followed by the footer return link');await page.keyboard.press('Enter');
      } else await back.click();
      assert.equal(await input.evaluate(el=>el===document.activeElement),true);if(method==='Enter')assert.equal(await input.evaluate(el=>el.matches(':focus-visible')),true);
      const box=await input.boundingBox();assert.ok(box.y>=0&&box.y+box.height<=900,'search field is scrolled into view');
      assert.equal(await input.inputValue(),'unsubmitted edit');assert.equal(new URL(page.url()).hash,'#q');assert.equal(new URL(page.url()).searchParams.get('q'),'Fixture');assert.equal(new URL(page.url()).searchParams.get('keep'),'test');
      assert.deepEqual(await page.locator('#results,#live-results,#archive-status,#live-status,#search-context,#sources').allTextContents(),before,'return preserves submitted results/context/provider terms');assert.deepEqual(sent,['Fixture','Fixture']);
      const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');assert.ok(nodes.some(n=>!n.ignored&&n.role?.value==='link'&&n.name?.value==='Back to search'));
      await page.keyboard.press('Tab');assert.equal(await page.getByRole('button',{name:'Search intelligence ↗',exact:true}).evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      await input.fill('Refined');await input.press('Enter');await page.waitForFunction(()=>document.querySelector('#live-status').textContent.startsWith('16 records returned'));
      assert.deepEqual(sent.slice(-2),['Refined','Refined']);assert.equal(new URL(page.url()).searchParams.get('q'),'Refined');assert.equal(new URL(page.url()).hash,'#q');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    }
    assert.equal(documents,1);assert.equal(archives,1);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  for(const width of [320,768,1280]) {
    const context=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:900}}),page=await context.newPage(),unexpected=[];
    await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:original});if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();});
    await page.goto('https://search.example/global-search.html?q=Fixture');assert.equal(await page.locator('footer .return-search').isVisible(),false);assert.equal(await page.getByRole('link',{name:'Back to search',exact:true}).count(),0);assert.equal(await page.getByRole('link',{name:'Reload this page',exact:true}).isVisible(),true);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 15 return-search cases at 320/768/1280px reproduce no footer return action, then verify native last-provider Tab/Enter and pointer return to the visible labelled search field with a 44px link. Query/edit/URL parameters/results/status/provider context retained with no jump requests/reload; next Tab reaches submit and native Enter refines the query. No-script fallback hides the inactive return link; no overflow/storage/errors/unexpected requests.');
  for(const oldRetry of [true,false])for(const failed of ['both','OpenAlex','Crossref'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[],sent=[];let archives=0,documents=0,recover=false,hold=false,held=[],ready;
    const html=oldRetry?original.replace('retry.hidden=available===requests.length;','retry.hidden=true;'):original;assert.ok(!oldRetry||html!==original);
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html'){documents++;return route.fulfill({contentType:'text/html',body:html});}
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){archives++;return json([]);}
      const provider=u.hostname==='api.openalex.org'?'OpenAlex':u.hostname==='api.crossref.org'?'Crossref':null;
      if(provider) {
        sent.push(u.searchParams.get(provider==='OpenAlex'?'search':'query'));
        const respond=()=>!recover&&(failed==='both'||failed===provider)?route.fulfill({status:500,headers:{'access-control-allow-origin':'*'},body:'unavailable'}):json(provider==='OpenAlex'?{results:[{id:'oa-fixture',display_name:'OpenAlex fixture',doi:'https://source.example/openalex'}]}:{message:{items:[{DOI:'crossref-fixture',title:['Crossref fixture'],URL:'https://source.example/crossref'}]}});
        if(hold)return new Promise(resolve=>{held.push(()=>resolve(respond()));if(held.length===2)ready();});return respond();
      }
      if(u.hostname==='source.example')return route.fulfill({contentType:'text/html',body:'<h1>Isolated retried source</h1>'});
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?q=fixture&keep=test');
    await page.waitForFunction(()=>!document.querySelector('#live-status').textContent.startsWith('Searching'));
    const retry=page.locator('#retry-scholarly'),input=page.locator('#q'),panel=page.getByRole('region',{name:'Research results from the open web',exact:true});
    if(oldRetry)assert.equal(await retry.isVisible(),false,'baseline provides no inline retry');
    else {
      assert.equal(await retry.isVisible(),true);const box=await retry.boundingBox();assert.ok(box.height>=44&&box.x>=0&&box.x+box.width<=width);
      const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
      assert.equal(nodes.find(n=>!n.ignored&&n.role?.value==='button'&&n.name?.value==='Retry scholarly search').description?.value,'Submitted search: fixture');
      await input.fill('unsubmitted edit');
      const activate=async method=>{if(method==='pointer')await retry.click();else{for(let tab=0;tab<8;tab++){await page.keyboard.press('Tab');if(await retry.evaluate(el=>el===document.activeElement))break;}assert.equal(await retry.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);await page.keyboard.press(method);}};
      hold=true;const queued=new Promise(resolve=>ready=resolve);await activate('Enter');await queued;
      assert.equal(await retry.isVisible(),false,'retry hidden while requests are pending');assert.equal(await panel.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'focus persists on named section when retry disappears');
      assert.match(await page.locator('#live-status').textContent(),/^Searching/);hold=false;for(const release of held.splice(0))release();
      await retry.waitFor({state:'visible'});assert.equal(await panel.evaluate(el=>el===document.activeElement),true);
      await activate('Space');await retry.waitFor({state:'visible'});assert.equal(await panel.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      recover=true;await activate('pointer');await page.waitForFunction(()=>document.querySelector('#live-status').textContent.startsWith('2 records returned from 2'));
      assert.equal(await retry.isVisible(),false);assert.equal(await panel.evaluate(el=>el===document.activeElement),true,'completion does not steal focus');
      assert.equal(await input.inputValue(),'unsubmitted edit');assert.equal(new URL(page.url()).searchParams.get('q'),'fixture');assert.equal(new URL(page.url()).searchParams.get('keep'),'test');
      assert.equal(await page.locator('#search-context').textContent(),'Submitted search: fixture');assert.deepEqual(sent,Array(8).fill('fixture'),'retry uses submitted query, never the unsubmitted edit');
      const heading=await page.locator('#live-heading').boundingBox();assert.ok(heading.y>=0&&heading.y+heading.height<=900);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
      const current=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');assert.equal(current.nodes.filter(n=>!n.ignored&&n.properties?.some(p=>p.name==='live'&&p.value?.value==='polite')).length,2);
      await page.getByRole('button',{name:'Clear search',exact:true}).click();assert.equal(await retry.isVisible(),false);assert.equal(await page.locator('#live-results .result').count(),0);
      await input.fill('fixture');await input.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('#live-results h3 a').length===2);assert.equal(await retry.isVisible(),false);
      assert.equal(sent.length,10);assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
      const first=page.locator('#live-results h3 a').first();for(let tab=0;tab<6;tab++){await page.keyboard.press('Tab');if(await first.evaluate(el=>el===document.activeElement))break;}assert.equal(await first.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      const popupPromise=context.waitForEvent('page');await page.keyboard.press('Enter');const popup=await popupPromise;await popup.waitForLoadState();assert.equal(popup.url(),'https://source.example/openalex');assert.equal(await popup.evaluate(()=>window.opener),null);assert.equal(await popup.getByRole('heading',{name:'Isolated retried source'}).isVisible(),true);
    }
    assert.equal(archives,1);assert.equal(documents,1);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 18 old/new scholarly-retry scenarios at 320/768/1280px cover either/both index failures. Native Tab/Enter/Space/pointer retry uses the submitted query despite edits, hides during pending/success/Clear and reappears after repeated failure; named-section focus persists without async stealing, native description/44px fit/two statuses retained. Recovery opens exact isolated source/null opener with one archive/document request and no overflow/storage/errors/unexpected requests.');
  for(const oldUnavailable of [true,false])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[];let archives=0,providers=0;
    const html=oldUnavailable?original.replace(':" · Source link unavailable"',':""'):original;assert.ok(!oldUnavailable||html!==original);
    const oa=[{id:'oa-https',display_name:'HTTPS record',doi:'https://source.example/https'},{id:'oa-js',display_name:'JavaScript record',doi:'javascript:alert(1)'},{id:'oa-data',display_name:'Data record',doi:'data:text/html,<script>alert(1)</script>'},{id:'oa-malformed',display_name:'Malformed record'+'W'.repeat(600),doi:'not a URL'}];
    const cr=[{DOI:'cr-http',title:['HTTP record'],URL:'http://source.example/http'},{DOI:'cr-ftp',title:['FTP record'],URL:'ftp://source.example/ftp'},{DOI:'cr-missing',title:['Missing URL record']}];
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:html});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){archives++;return json([]);}
      if(u.hostname==='api.openalex.org'){providers++;return json({results:u.searchParams.get('search')==='fixed'?oa.map((r,i)=>({...r,doi:'https://source.example/fixed-oa-'+i})):oa});}
      if(u.hostname==='api.crossref.org'){providers++;return json({message:{items:u.searchParams.get('query')==='fixed'?cr.map((r,i)=>({...r,URL:'https://source.example/fixed-cr-'+i})):cr}});}
      if(u.hostname==='source.example')return route.fulfill({contentType:'text/html',body:'<h1>Isolated usable source</h1>'});
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?q=fixture');await page.waitForFunction(()=>document.querySelectorAll('#live-results .result').length===7);
    const rows=page.locator('#live-results .result'),metadata=page.locator('#live-results small'),links=page.locator('#live-results h3 a'),unavailable=[1,2,3,5,6];
    assert.deepEqual(await links.evaluateAll(els=>els.map(el=>el.href)),['https://source.example/https','http://source.example/http'],'existing HTTP(S) allowlist retained');
    assert.match(await page.locator('#live-status').textContent(),/^7 records returned from 2 scholarly indexes/);
    for(const i of unavailable) {
      assert.equal(await rows.nth(i).locator('a,button,[tabindex]').count(),0);
      assert.equal((await metadata.nth(i).textContent()).includes('Source link unavailable'),!oldUnavailable);
    }
    for(const i of [0,4])assert.equal((await metadata.nth(i).textContent()).includes('Source link unavailable'),false,'no unsupported reachability claim for usable URLs');
    assert.equal(await page.locator('#live-results img,#live-results script').count(),0);
    if(!oldUnavailable) {
      const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
      assert.equal(nodes.filter(n=>!n.ignored&&n.role?.value==='StaticText'&&n.name?.value.includes('Source link unavailable')).length,5,'inline feedback exposed in native reading order');
      assert.equal(nodes.filter(n=>!n.ignored&&n.properties?.some(p=>p.name==='live'&&p.value?.value==='polite')).length,2,'row notes do not add live-region noise');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
      const input=page.locator('#q');await input.fill('fixed');await input.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('#live-results h3 a').length===7);
      assert.ok((await metadata.allTextContents()).every(s=>!s.includes('Source link unavailable')),'new usable results remove old feedback');
      await page.getByRole('button',{name:'Clear search',exact:true}).click();assert.equal(await rows.count(),0);
      await input.fill('fixture');await input.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('#live-results h3 a').length===2);
      assert.equal((await metadata.allTextContents()).filter(s=>s.includes('Source link unavailable')).length,5);assert.equal(providers,6);
      assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
      await input.focus();for(let tab=0;tab<6;tab++){await page.keyboard.press('Tab');if(await links.first().evaluate(el=>el===document.activeElement))break;}
      assert.equal(await links.first().evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);await page.keyboard.press('Tab');
      assert.equal(await links.nth(1).evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'next Tab skips unavailable titles');
      const popupPromise=context.waitForEvent('page');await page.keyboard.press('Enter');const popup=await popupPromise;await popup.waitForLoadState();
      assert.equal(popup.url(),'http://source.example/http');assert.equal(await popup.evaluate(()=>window.opener),null);assert.equal(await popup.getByRole('heading',{name:'Isolated usable source'}).isVisible(),true);
    }
    assert.equal(archives,1);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: six old/new unavailable-source scenarios at 320/768/1280px explain missing/malformed/javascript/data/FTP URLs with visible/native inline text while retaining all seven records and existing HTTP(S) links. No fake controls/unsafe navigation/extra live regions; usable new results/Clear remove stale feedback, native Tab skips unlinked titles and Enter opens exact isolated HTTP source with null opener, without overflow/storage/errors/unexpected requests.');
  const recordIdSuffix='+(sourceId?" · Record ID: "+sourceId:"")';
  for(const oldIdPreview of [true,false])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[];let archives=0,providers=0;
    const html=oldIdPreview?original.replace(recordIdSuffix,''):original;assert.ok(!oldIdPreview||html!==original);
    const doi='https://doi.org/10.1234/Exact.Case',oaId='https://openalex.org/W123456789',longId='10.5678/'+ 'U'.repeat(600)+'é/Part',literalId='<img src=x onerror=alert(1)>';
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:html});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){archives++;return json([]);}
      if(u.hostname==='api.openalex.org'){providers++;return json({results:[{id:oaId,display_name:'Fixture record',doi},{id:oaId,display_name:'OpenAlex record',primary_location:{landing_page_url:'https://publisher.example/record'}}]});}
      if(u.hostname==='api.crossref.org'){providers++;return json({message:{items:[{DOI:longId,title:['Crossref record'],URL:'https://publisher.example/crossref'},{title:['Missing identifier'],URL:'https://publisher.example/missing'},{DOI:literalId,title:['Literal identifier'],URL:'javascript:alert(1)'}]}});}
      if(u.href===doi)return route.fulfill({contentType:'text/html',body:'<h1>Isolated source record</h1>'});
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?q=fixture');await page.waitForFunction(()=>document.querySelectorAll('#live-results .result').length===5);
    const metadata=page.locator('#live-results small'),rows=page.locator('#live-results .result'),links=page.locator('#live-results h3 a');
    assert.equal(await links.count(),4);assert.equal(await links.first().getAttribute('href'),doi);assert.equal(await links.first().textContent(),'Fixture record ↗');
    if(oldIdPreview)assert.ok((await metadata.allTextContents()).every(s=>!s.includes('Record ID:')));
    else {
      for(const [index,id] of [[0,doi],[1,oaId],[2,longId],[4,literalId]])assert.ok((await metadata.nth(index).textContent()).endsWith(' · Record ID: '+id),'complete source identifier preserved without normalization/truncation');
      assert.equal((await metadata.nth(3).textContent()).includes('Record ID:'),false,'missing IDs are not invented');
      assert.equal(await rows.nth(4).locator('img,script,a').count(),0,'identifier markup stays inert text and unsafe source URL stays unlinked');
      const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
      for(const [index,name,id] of [[0,'Fixture record ↗',doi],[1,'OpenAlex record ↗',oaId],[2,'Crossref record ↗',longId]])assert.ok(nodes.find(n=>!n.ignored&&n.role?.value==='link'&&n.name?.value===name).description?.value.endsWith('Record ID: '+id));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
      const input=page.locator('#q');await page.getByRole('button',{name:'Clear search',exact:true}).click();assert.equal(await rows.count(),0);
      await input.fill('fixture');await input.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('#live-results .result').length===5);
      assert.ok((await metadata.first().textContent()).endsWith('Record ID: '+doi));assert.equal(providers,4);
      assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
      await input.focus();for(let tab=0;tab<6;tab++){await page.keyboard.press('Tab');if(await links.first().evaluate(el=>el===document.activeElement))break;}
      assert.equal(await links.first().evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      const popupPromise=context.waitForEvent('page');await page.keyboard.press('Enter');const popup=await popupPromise;await popup.waitForLoadState();
      assert.equal(popup.url(),doi);assert.equal(await popup.evaluate(()=>window.opener),null);assert.equal(await popup.getByRole('heading',{name:'Isolated source record'}).isVisible(),true);
    }
    assert.equal(archives,1);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: six old/new source-record-ID preview scenarios at 320/768/1280px expose full DOI URL/OpenAlex/bare long Unicode identifiers in visible metadata and native descriptions, omit missing IDs, keep identifier markup inert and unsafe URLs unlinked. Titles/destinations/tab stops remain; Clear/search restores IDs, native Tab/Enter opens the exact isolated source with null opener, no overflow/storage/errors/unexpected requests.');
  const alsoReturned='+(x.returnedBy.length>1?" · Also returned by: "+x.returnedBy.slice(1).join(", "):"")';
  for(const oldProvenance of [true,false])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[];let archives=0,providers=0,releaseOpenAlex;
    const openAlexGate=new Promise(resolve=>releaseOpenAlex=resolve),html=oldProvenance?original.replace(alsoReturned,''):original;assert.ok(!oldProvenance||html!==original);
    const oaShared={id:'oa-shared',display_name:'First preview',publication_date:'2026-01-02',doi:'https://doi.org/10.fixture/shared',authorships:[{author:{display_name:'First author'}}]};
    const crossShared={DOI:'10.FIXTURE/SHARED',title:['Later preview'],URL:'https://publisher.example/later',published:{'date-parts':[[2025,2,3]]},author:[{given:'Later',family:'Author'}]};
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',async route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:html});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){archives++;return json([]);}
      if(u.hostname==='api.openalex.org') {
        providers++;if(u.searchParams.get('search')==='solo')return route.fulfill({status:500,headers:{'access-control-allow-origin':'*'},body:'unavailable'});
        await openAlexGate;return json({results:[oaShared,{...oaShared,display_name:'Same-index repeat'},{id:'oa-unique',display_name:'OpenAlex only',doi:'https://doi.org/10.fixture/oa'}]});
      }
      if(u.hostname==='api.crossref.org') {
        providers++;return json({message:{items:u.searchParams.get('query')==='solo'?[crossShared]:[crossShared,{...crossShared,DOI:'10.fixture/shared'},{DOI:'10.fixture/different',title:['First preview'],URL:'https://doi.org/10.fixture/different'}]}});
      }
      if(u.hostname==='doi.org')return route.fulfill({contentType:'text/html',body:'<h1>Isolated scholarly source</h1>'});
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    const crossrefResponse=page.waitForResponse(r=>new URL(r.url()).hostname==='api.crossref.org');
    await page.goto('https://search.example/global-search.html?q=fixture');await crossrefResponse;releaseOpenAlex();
    await page.waitForFunction(()=>document.querySelectorAll('#live-results .result').length===3);
    const shared=page.locator('#live-results h3 a').first(),metadata=page.locator('#live-results small');
    assert.deepEqual(await page.locator('#live-results h3 a').allTextContents(),['First preview ↗','OpenAlex only ↗','First preview ↗'],'existing duplicate matching/order remains, different DOI with same title remains distinct');
    assert.equal(await shared.getAttribute('href'),'https://doi.org/10.fixture/shared');assert.equal(await page.locator('#live-results .result p').first().textContent(),'First author');
    const firstMetadata='OpenAlex · 2026-01-02 · Link destination: doi.org'+(oldProvenance?'':' · Also returned by: Crossref')+' · Record ID: https://doi.org/10.fixture/shared';
    assert.equal(await metadata.first().textContent(),firstMetadata,'same-index repeats never repeat attribution; later title/date/author/URL do not overwrite the first preview');
    assert.ok((await metadata.allTextContents()).slice(1).every(x=>!x.includes('Also returned by:')),'unique records have no added attribution');
    assert.match(await page.locator('#live-status').textContent(),/^3 records returned from 2 scholarly indexes/);
    const cdp=await context.newCDPSession(page),{nodes}=await cdp.send('Accessibility.getFullAXTree');
    assert.equal(nodes.find(n=>!n.ignored&&n.role?.value==='link'&&n.name?.value==='First preview ↗').description?.value,'Scholarly source and external discovery links open in a new tab. '+firstMetadata);
    if(!oldProvenance) {
      const input=page.locator('#q');await input.fill('solo');await input.press('Enter');
      await page.waitForFunction(()=>document.querySelector('#live-status').textContent.includes('Partial coverage: OpenAlex unavailable'));
      assert.equal(await metadata.count(),1);assert.equal(await metadata.textContent(),'Crossref · 2025-2-3 · Link destination: publisher.example · Record ID: 10.FIXTURE/SHARED','a new partial search has no stale attribution');
      await page.getByRole('button',{name:'Clear search',exact:true}).click();assert.equal(await metadata.count(),0);
      await input.fill('fixture');await input.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('#live-results .result').length===3);
      assert.equal(await metadata.first().textContent(),firstMetadata);assert.equal(providers,6);assert.equal(await shared.getAttribute('aria-describedby'),'external-tab-note '+await metadata.first().getAttribute('id'));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
      await input.focus();for(let tab=0;tab<6;tab++){await page.keyboard.press('Tab');if(await shared.evaluate(el=>el===document.activeElement))break;}
      assert.equal(await shared.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      const popupPromise=context.waitForEvent('page');await page.keyboard.press('Enter');const popup=await popupPromise;await popup.waitForLoadState();
      assert.equal(popup.url(),'https://doi.org/10.fixture/shared');assert.equal(await popup.evaluate(()=>window.opener),null);assert.equal(await popup.getByRole('heading',{name:'Isolated scholarly source'}).isVisible(),true);
      assert.equal(new URL(page.url()).searchParams.get('q'),'fixture');
    }
    assert.equal(archives,1);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: six old/new scholarly index-attribution scenarios at 320/768/1280px preserve Crossref attribution in visible/native link descriptions for a shared DOI, even when Crossref responds first. Same-index repeats add no attribution; first title/date/author/URL, deduplicated count/order and distinct DOI same-title records remain. New partial search/Clear/retry removes stale attribution; native Tab/Enter opens the exact isolated source with null opener, no overflow/storage/errors/unexpected requests.');
  for(const oldJump of [true,false])for(const method of ['Enter','pointer'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[],requests=[];let documents=0;
    const jumpMarkup='<a class="archive-jump" href="#external-discovery">Jump to external discovery</a>';
    const html=oldJump?original.replace(jumpMarkup,''):original;assert.ok(!oldJump||html!==original);
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html'){documents++;return route.fulfill({contentType:'text/html',body:html});}
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){requests.push(u.href);return json(Array.from({length:85},(_,i)=>({id:i+1,title:'fixture case '+i})));}
      if(u.hostname==='api.openalex.org'){requests.push(u.href);return json({results:Array.from({length:16},(_,i)=>({id:'source-'+i,display_name:'fixture scholarly '+i,doi:'https://doi.org/10.fixture/'+i}))});}
      if(u.hostname==='api.crossref.org'){requests.push(u.href);return json({message:{items:[]}});}
      if(u.hostname==='scholar.google.com')return route.fulfill({contentType:'text/html',body:'<h1>Isolated external destination</h1>'});
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?q=fixture&keep=test');
    await page.waitForFunction(()=>document.querySelectorAll('#results h3 a').length===40&&document.querySelectorAll('#live-results h3 a').length===16);
    const jump=page.getByRole('link',{name:'Jump to external discovery',exact:true}),first=page.locator('#sources a').first(),before=requests.length;
    const archive=await page.locator('#archive-status').textContent(),scholarly=await page.locator('#live-status').textContent();
    if(oldJump) {
      assert.equal(await jump.count(),0);await page.locator('#q').focus();let tabs=0;
      while(tabs<80&&!await first.evaluate(el=>el===document.activeElement)){await page.keyboard.press('Tab');tabs++;}
      assert.ok(tabs>=58&&tabs<80,'baseline requires passing 16 scholarly links and 40 archive links: '+tabs);
    } else {
      const r=await jump.boundingBox();assert.ok(r.height>=44&&r.x>=0&&r.x+r.width<=width);
      if(method==='Enter') {
        await page.locator('#q').focus();for(let i=0;i<5;i++){await page.keyboard.press('Tab');if(await jump.evaluate(el=>el===document.activeElement))break;}
        assert.equal(await jump.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);await page.keyboard.press('Enter');
      } else await jump.click();
      const panel=page.getByRole('region',{name:'Search beyond the Atlas',exact:true});
      assert.equal(await panel.evaluate(el=>el===document.activeElement),true);assert.equal(await panel.getAttribute('tabindex'),'-1');
      if(method==='Enter')assert.equal(await panel.evaluate(el=>el.matches(':focus-visible')),true);
      const heading=await page.locator('#discovery-heading').boundingBox();assert.ok(heading.y>=0&&heading.y+heading.height<=900);
      assert.equal(new URL(page.url()).hash,'#external-discovery');assert.equal(new URL(page.url()).searchParams.get('q'),'fixture');assert.equal(new URL(page.url()).searchParams.get('keep'),'test');
      const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
      const region=nodes.find(n=>!n.ignored&&n.role?.value==='region'&&n.name?.value==='Search beyond the Atlas');
      assert.match(region.description?.value,/Submitted search: fixture/);assert.match(region.description?.value,/open in a new tab/);
      await page.keyboard.press('Tab');assert.equal(await first.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'next Tab enters external discovery, bypassing results');
      assert.equal(requests.length,before);assert.equal(documents,1);assert.equal(await page.locator('#archive-status').textContent(),archive);assert.equal(await page.locator('#live-status').textContent(),scholarly);
      assert.equal(await page.locator('#results h3 a').count(),40);assert.equal(await page.locator('#live-results h3 a').count(),16);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
      assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
      const popupPromise=context.waitForEvent('page');await page.keyboard.press('Enter');const popup=await popupPromise;await popup.waitForLoadState();
      assert.equal(popup.url(),'https://scholar.google.com/scholar?q=fixture');assert.equal(await popup.evaluate(()=>window.opener),null);
      assert.equal(await popup.getByRole('heading',{name:'Isolated external destination'}).isVisible(),true);
      assert.equal(new URL(page.url()).hash,'#external-discovery');
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 12 old/new external-discovery jump scenarios at 320/768/1280px reproduce 58+ Tab navigation through scholarly/archive results. Native Enter/pointer jump focuses and scrolls the named external region, next Tab reaches Google Scholar, and Enter opens its exact isolated query URL with null opener. Visible 44px link/heading fit, query/unrelated URL state/results/status retained, no new jump requests/reload/storage/overflow/errors/unexpected requests.');
  const duplicateSuffix="+(titleCounts.get(String(c.title).trim().toLocaleLowerCase())>1?' · Case ID: '+String(c.id):'')";
  for(const oldNames of [true,false])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[];let archives=0,providers=0;
    const html=oldNames?original.replace(duplicateSuffix,''):original;assert.ok(!oldNames||html!==original);
    const fixtures=Array.from({length:85},(_,i)=>({id:i+1,title:i===0?'Shared title':i===84?' SHARED TITLE ':'Record '+(i+1),summary:'Published fixture record',category:'Category'}));
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:html});
      if(u.origin==='https://search.example'&&u.pathname==='/paper-trails.html')return route.fulfill({contentType:'text/html',body:'<h1>Isolated case destination</h1>'});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){archives++;return json(fixtures);}
      if(['api.openalex.org','api.crossref.org'].includes(u.hostname)){providers++;return json(u.hostname==='api.openalex.org'?{results:[]}:{message:{items:[]}});}
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?q=fixture');await page.waitForFunction(()=>document.querySelectorAll('#results h3 a').length===40);
    const rows=page.locator('#results h3 a'),input=page.getByRole('searchbox',{name:'What are you investigating?'}),cdp=await context.newCDPSession(page);
    assert.equal(await rows.first().textContent(),oldNames?'Shared title':'Shared title · Case ID: 1','a duplicate beyond the first batch still distinguishes the first link');
    assert.equal(await rows.nth(1).textContent(),'Record 2','unique titles remain unchanged');
    assert.equal(await rows.first().getAttribute('aria-label'),null,'visible text supplies the native name');
    const names=async()=>{const {nodes}=await cdp.send('Accessibility.getFullAXTree');return nodes.filter(n=>!n.ignored&&n.role?.value==='link').map(n=>n.name?.value)};
    assert.ok((await names()).includes(oldNames?'Shared title':'Shared title · Case ID: 1'));
    await page.locator('.archive-more').click();assert.equal(await rows.count(),80);
    await page.locator('.archive-more').press('Enter');assert.equal(await rows.count(),85);
    assert.deepEqual(await rows.allTextContents(),fixtures.map(c=>c.title+(!oldNames&&[1,85].includes(c.id)?' · Case ID: '+c.id:'')),'order and original title text remain');
    assert.deepEqual(await rows.evaluateAll(els=>els.map(el=>el.getAttribute('href'))),fixtures.map(c=>'./paper-trails.html#case-'+c.id));
    assert.ok((await names()).includes(oldNames?'SHARED TITLE':'SHARED TITLE · Case ID: 85'));
    assert.equal(providers,2,'expansion does not query providers');
    if(!oldNames) {
      for(const [term,id,label] of [['#1',1,'Shared title · Case ID: 1'],['#85',85,' SHARED TITLE  · Case ID: 85']]) {
        await input.fill(term);await input.press('Enter');assert.equal(await rows.count(),1);assert.equal(await rows.textContent(),label,'suffix stays stable when filtered to one record');
        assert.equal(await rows.getAttribute('href'),'./paper-trails.html#case-'+id);
      }
      await page.getByRole('button',{name:'Clear search',exact:true}).click();assert.equal(await rows.count(),0);
      await input.fill('fixture');await input.press('Enter');assert.equal(await rows.count(),40);assert.equal(await rows.first().textContent(),'Shared title · Case ID: 1');
      await input.fill('#85');await input.press('Enter');
      await page.waitForFunction(()=>document.getElementById('live-status').textContent.startsWith('0 records returned'));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
      assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
      await page.getByRole('link',{name:'Jump to published case matches',exact:true}).press('Enter');await page.keyboard.press('Tab');
      assert.equal(await rows.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      await page.keyboard.press('Enter');await page.waitForURL('https://search.example/paper-trails.html#case-85');
    }
    assert.equal(archives,1);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: six old/new duplicate-name scenarios at 320/768/1280px verify native AX names from visible Case ID suffixes, case/whitespace-normalized duplicate detection across all loaded records including beyond 40, stable names after filtering and Clear, unchanged unique titles/order/destinations and native Tab/Enter routing to case85 without overflow/storage/errors/unexpected requests.');
  const moreTail="if(found.length>40)status.textContent+=' · Showing '+Math.min(visibleCount,found.length)+' of '+found.length;if(found.length>visibleCount){const more=elem('button','Show '+Math.min(40,found.length-visibleCount)+' more cases','archive-more');more.type='button';more.onclick=()=>render(term,visibleCount+40,visibleCount);results.append(more)}if(focusIndex!==null)results.querySelectorAll('h3 a')[focusIndex]?.focus()";
  for(const oldLimit of [true,false])for(const method of ['Enter','Space','pointer'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[];let archives=0,providers=0;
    const html=oldLimit?original.replace('found.slice(0,visibleCount)','found.slice(0,40)').replace(moreTail,"if(found.length>40)results.append(elem('p','Showing the first 40 matches. Refine your search to narrow the results.','hint'))"):original;assert.ok(!oldLimit||html!==original);
    const fixtures=Array.from({length:85},(_,i)=>({id:i+1,title:'Fixture '+(i+1),summary:'Published fixture record',category:'Category'}));
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:html});
      if(u.origin==='https://search.example'&&u.pathname==='/paper-trails.html')return route.fulfill({contentType:'text/html',body:'<h1>Isolated case destination</h1>'});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){archives++;return json(fixtures);}
      if(['api.openalex.org','api.crossref.org'].includes(u.hostname)){providers++;return json(u.hostname==='api.openalex.org'?{results:[]}:{message:{items:[]}});}
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?q=Fixture&keep=fixture');await page.waitForFunction(()=>document.querySelectorAll('#results h3 a').length===40);
    const rows=page.locator('#results h3 a'),more=page.locator('.archive-more'),input=page.getByRole('searchbox',{name:'What are you investigating?'});
    if(oldLimit){assert.equal(await more.count(),0);assert.match(await page.locator('#results').textContent(),/Showing the first 40 matches/);}
    else {
      const activate=async()=>{const r=await more.boundingBox();assert.ok(r.height>=44&&r.x>=0&&r.x+r.width<=width);if(method==='pointer')await more.click();else {await rows.last().focus();await page.keyboard.press('Tab');assert.equal(await more.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);await page.keyboard.press(method);}};
      assert.match(await page.locator('#archive-status').textContent(),/Showing 40 of 85/);
      const first=await rows.allTextContents();await input.fill('Gamma');
      await activate();assert.equal(await rows.count(),80);assert.deepEqual((await rows.allTextContents()).slice(0,40),first);
      assert.equal(await rows.nth(40).evaluate(el=>el===document.activeElement),true);assert.equal(await more.textContent(),'Show 5 more cases');assert.match(await page.locator('#archive-status').textContent(),/Showing 80 of 85/);
      assert.equal(await input.inputValue(),'Gamma');assert.equal(new URL(page.url()).searchParams.get('q'),'Fixture','expansion uses submitted query, not unsubmitted editing');
      await activate();assert.equal(await rows.count(),85);assert.equal(await more.count(),0);assert.equal(await rows.nth(80).evaluate(el=>el===document.activeElement),true);
      assert.match(await page.locator('#archive-status').textContent(),/Showing 85 of 85/);assert.equal(providers,2,'expansion never re-queries providers');
      const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');assert.ok(nodes.some(n=>!n.ignored&&n.role?.value==='status'&&n.childIds?.length));
      assert.equal(await page.locator('#results small').evaluateAll(els=>new Set(els.map(el=>el.id)).size===85),true);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
      await input.fill('#1');await input.press('Enter');assert.equal(await rows.count(),1);assert.equal(await more.count(),0);
      await input.fill('Fixture');await input.press('Enter');assert.equal(await rows.count(),40);assert.equal(await more.textContent(),'Show 40 more cases');
      await page.getByRole('button',{name:'Clear search',exact:true}).click();assert.equal(await rows.count(),0);assert.equal(await more.count(),0);
      await input.fill('Fixture');await input.press('Enter');await activate();await activate();
      assert.equal(await rows.nth(80).evaluate(el=>el===document.activeElement),true);assert.equal(new URL(page.url()).searchParams.get('keep'),'fixture');
      assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
      await page.keyboard.press('Enter');await page.waitForURL('https://search.example/paper-trails.html#case-81');
    }
    assert.equal(archives,1);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 18 old/new archive-batch scenarios at 320/768/1280px reproduce unreachable matches after 40 and verify native Enter/Space/pointer expansion 40→80→85, 44px fit, first-new-case focus, complete ordered results/unique descriptions and final-button removal. Expansion retains submitted query despite edits and makes no provider/archive requests; new search/Clear reset the batch, and Enter opens exact case81 without overflow/storage/errors/unexpected requests.');
  const caseDescription="small.id='archive-case-meta-'+index;a.setAttribute('aria-describedby',small.id);";
  for(const oldContext of [true,false])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[];let archives=0,providers=0;
    const html=oldContext?original.replace("+' · Case ID: '+c.id",'').replace(caseDescription,'').replace(duplicateSuffix,''):original;assert.ok(!oldContext||html!==original);
    const longId='i'.repeat(180),fixtures=[{id:3,title:'Shared record',category:'Category',case_number:7},{id:32,title:'Shared record',category:'Category',case_number:7},{id:longId,title:'Long record',category:'c'.repeat(180),case_number:'n'.repeat(180)}];
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:html});
      if(u.origin==='https://search.example'&&u.pathname==='/paper-trails.html')return route.fulfill({contentType:'text/html',body:'<h1>Isolated case destination</h1>'});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){archives++;return json(fixtures);}
      if(['api.openalex.org','api.crossref.org'].includes(u.hostname)){providers++;return json(u.hostname==='api.openalex.org'?{results:[]}:{message:{items:[]}});}
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?q=record');await page.waitForFunction(()=>document.querySelectorAll('#results h3 a').length===3);
    const cdp=await context.newCDPSession(page),{nodes}=await cdp.send('Accessibility.getFullAXTree');
    const links=nodes.filter(n=>!n.ignored&&n.role?.value==='link'&&n.name?.value.startsWith('Shared record'));assert.equal(links.length,2,'original title text leads each link name');
    assert.deepEqual(await page.locator('#results h3 a').allTextContents(),oldContext?['Shared record','Shared record','Long record']:['Shared record · Case ID: 3','Shared record · Case ID: 32','Long record']);
    if(oldContext)assert.ok(links.every(n=>!n.description?.value),'baseline has no per-case accessible description');
    else {
      assert.deepEqual(links.map(n=>n.description?.value),['Category · #7 · Case ID: 3','Category · #7 · Case ID: 32']);
      const validate=()=>page.locator('#results').evaluate(el=>{const ids=[...el.querySelectorAll('small')].map(s=>s.id);return new Set(ids).size===ids.length&&[...el.querySelectorAll('h3 a')].every(a=>{const id=a.getAttribute('aria-describedby');return document.querySelectorAll('[id="'+id+'"]').length===1&&a.closest('.result').querySelector('small').id===id})});
      assert.equal(await validate(),true,'each description references its own visible row');
      assert.equal(await page.locator('#results small').last().textContent(),'c'.repeat(180)+' · #'+ 'n'.repeat(180)+' · Case ID: '+longId);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
      const input=page.getByRole('searchbox',{name:'What are you investigating?'});await input.fill('#32');await input.press('Enter');
      assert.equal(await page.locator('#results small').textContent(),'Category · #7 · Case ID: 32');assert.equal(await validate(),true);
      const current=await cdp.send('Accessibility.getFullAXTree');assert.equal(current.nodes.find(n=>!n.ignored&&n.role?.value==='link'&&n.name?.value==='Shared record · Case ID: 32').description?.value,'Category · #7 · Case ID: 32');
      await input.fill('record');await input.press('Enter');assert.equal(await validate(),true,'rerendered IDs remain unique and current');
      await page.waitForFunction(()=>document.getElementById('live-status').textContent.startsWith('0 records returned'));
      assert.equal(providers,6);assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
      await page.getByRole('link',{name:'Jump to published case matches',exact:true}).press('Enter');await page.keyboard.press('Tab');
      assert.equal(await page.locator('#results h3 a').nth(0).evaluate(el=>el===document.activeElement),true);await page.keyboard.press('Tab');
      assert.equal(await page.locator('#results h3 a').nth(1).evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      assert.equal(await page.locator('#results h3 a').nth(1).getAttribute('href'),'./paper-trails.html#case-32');
      await page.keyboard.press('Enter');await page.waitForURL('https://search.example/paper-trails.html#case-32');
    }
    assert.equal(archives,1);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: six old/new case-context scenarios at 320/768/1280px reproduce identical un-described titles and verify distinct native AX descriptions using visible category/number/Case ID. Original title text leads distinct duplicate names and destinations remain; complete long metadata wraps, unique description IDs stay attached to the correct row after filtering/rerender, and native Tab/Enter opens the intended second same-title case with one archive request and no storage/errors/unexpected requests.');
  const idDeclaration=",caseId=term.trim().startsWith('#')?term.trim().slice(1):null",idFilter='caseId!==null?String(c.id)===caseId:';
  for(const oldId of [true,false])for(const method of ['Enter','pointer'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[],sent=[];let archives=0;
    const html=oldId?original.replace(idDeclaration,'').replace(idFilter,''):original;assert.ok(!oldId||html!==original);
    const fixtures=[{id:32,title:'Same title'},{id:'032',title:'Same title'},{id:'AbC',title:'Upper case'},{id:'abc',title:'Lower case'},{id:99,title:'32 documentary',summary:'Mentions #32 without being that case'}];
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:html});
      if(u.origin==='https://search.example'&&u.pathname==='/paper-trails.html')return route.fulfill({contentType:'text/html',body:'<h1>Isolated case destination</h1>'});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){archives++;return json(fixtures);}
      if(['api.openalex.org','api.crossref.org'].includes(u.hostname)){sent.push(u.searchParams.get(u.hostname==='api.openalex.org'?'search':'query'));return json(u.hostname==='api.openalex.org'?{results:[]}:{message:{items:[]}});}
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?keep=fixture');
    await page.waitForFunction(()=>document.getElementById('archive-status').textContent.includes('published cases loaded'));
    const input=page.getByRole('searchbox',{name:'What are you investigating?'});
    const submit=async term=>{await input.fill(term);if(method==='Enter')await input.press('Enter');else await page.getByRole('button',{name:'Search intelligence ↗',exact:true}).click();await page.waitForFunction(()=>document.getElementById('live-status').textContent.startsWith('0 records returned'));};
    await submit('  #32  ');
    assert.equal(await page.locator('#results h3 a').getAttribute('href'),oldId?'./paper-trails.html#case-99':'./paper-trails.html#case-32','baseline matches a text mention instead of the exact record');
    if(!oldId) {
      for(const [term,id] of [['#032','032'],['#AbC','AbC'],['#abc','abc'],['#ABC',null],['#3',null],['#',null],['#00032',null],['32','99']]) {
        await submit(term);assert.equal(await page.locator('#results h3 a').count(),id===null?0:1);
        if(id!==null)assert.equal(await page.locator('#results h3 a').getAttribute('href'),'./paper-trails.html#case-'+id);
        assert.equal(new URL(page.url()).searchParams.get('q'),term);assert.equal(new URL(page.url()).searchParams.get('keep'),'fixture');
      }
      const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree'),field=nodes.find(n=>!n.ignored&&n.role?.value==='searchbox');
      assert.ok(field.description?.value.includes('For archive matches, enter # followed by an exact Case ID.'));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
      await page.getByRole('button',{name:'Clear search',exact:true}).click();assert.equal(await input.inputValue(),'');assert.equal(await page.locator('#results h3 a').count(),0);
      await submit('#32');assert.deepEqual(sent.slice(-2),['#32','#32'],'scholarly query behavior unchanged');
      await page.getByRole('link',{name:'Jump to published case matches',exact:true}).press('Enter');await page.keyboard.press('Tab');
      assert.equal(await page.locator('#results h3 a').evaluate(el=>el===document.activeElement),true);
      await page.keyboard.press('Enter');await page.waitForURL('https://search.example/paper-trails.html#case-32');
      assert.equal(await page.getByRole('heading',{name:'Isolated case destination'}).isVisible(),true);
    }
    assert.equal(archives,1,'all searches use the loaded published index');assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 12 old/new Case ID scenarios at 320/768/1280px reproduce text-mention false matches, then verify exact numeric/string/case-sensitive IDs, leading-zero distinction, duplicate titles, partial/unknown/empty IDs, numeric text search, visible native AX instructions, Clear recovery and native Tab/Enter exact case routing. Enter/pointer submission preserves query/provider behavior and one archive request, without overflow/page errors/unexpected requests.');
  const nonblankRule=String.raw` pattern=".*\S.*" title="Enter at least one non-space character."`;
  for(const oldPattern of [true,false])for(const method of ['Enter','pointer'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[],sent=[];let archives=0;
    const html=oldPattern?original.replace(nonblankRule,''):original;assert.ok(!oldPattern||html!==original);
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:html});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){archives++;return json(records);}
      if(u.hostname==='api.openalex.org'||u.hostname==='api.crossref.org'){
        const term=u.searchParams.get(u.hostname==='api.openalex.org'?'search':'query');sent.push({host:u.hostname,term});
        return json(u.hostname==='api.openalex.org'?{results:[{id:term,display_name:term+' source',doi:'https://doi.org/10.fixture/'+term}]}:{message:{items:[]}});
      }
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?keep=fixture&q=Giza#retained');
    await page.waitForFunction(()=>document.querySelector('#results h3 a')&&document.querySelector('#live-results h3 a'));
    const input=page.getByRole('searchbox',{name:'What are you investigating?'}),submit=page.getByRole('button',{name:'Search intelligence ↗',exact:true});
    await input.fill('   ');assert.equal(sent.length,2,'editing does not send a query');
    if(method==='Enter')await input.press('Enter');else await submit.click();
    if(oldPattern){
      assert.equal(await input.inputValue(),'','baseline trims whitespace into a reset');assert.equal(new URL(page.url()).searchParams.has('q'),false);
      assert.equal(await page.locator('#results h3 a').count(),0);assert.equal(await page.locator('#live-results .result').count(),0);
    } else {
      assert.equal(await input.inputValue(),'   ');
      assert.equal(await input.evaluate(el=>el.validity.patternMismatch&&!el.validity.valid&&el.validationMessage.length>0&&el===document.activeElement),true,'native validation rejects spaces and focuses the input');
      assert.equal(new URL(page.url()).searchParams.get('q'),'Giza');assert.equal(await page.locator('#search-context').textContent(),'Submitted search: Giza');
      assert.equal(await page.locator('#results h3 a').textContent(),'Giza');assert.equal(await page.locator('#live-results h3 a').textContent(),'Giza source ↗');
      const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree'),field=nodes.find(n=>!n.ignored&&n.role?.value==='searchbox');
      assert.ok(field.properties.some(p=>p.name==='invalid'&&[true,'true'].includes(p.value?.value)),'native AX exposes invalid input');
      assert.ok(field.description?.value.includes('Enter at least one non-space character.'));
    }
    assert.equal(sent.length,2,'blank submission makes no provider request');assert.equal(archives,1);
    assert.equal(new URL(page.url()).searchParams.get('keep'),'fixture');assert.equal(new URL(page.url()).hash,'#retained');
    await input.fill(' Alpha ');assert.equal(await input.evaluate(el=>el.validity.valid),true,'surrounding spaces are allowed with a real term');
    if(method==='Enter')await input.press('Enter');else await submit.click();
    await page.waitForFunction(()=>document.querySelector('#live-results h3 a')?.textContent==='Alpha source ↗');
    assert.equal(await input.inputValue(),'Alpha');assert.equal(new URL(page.url()).searchParams.get('q'),'Alpha');assert.equal(await page.locator('#results h3 a').textContent(),'Alpha');
    assert.deepEqual(sent.slice(2).sort((a,b)=>a.host.localeCompare(b.host)),[{host:'api.crossref.org',term:'Alpha'},{host:'api.openalex.org',term:'Alpha'}]);
    assert.equal(archives,1);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 12 old/new nonblank search cases at 320/768/1280px reproduce whitespace submission clearing prior results. Native Enter/pointer validation now retains the submitted query, archive/scholarly results and URL, focuses an invalid searchbox with visible associated instruction, and sends no new requests. Corrected padded terms submit trimmed exact queries to both indexes with one archive request, no overflow/storage/errors/unexpected requests.');
  for(const mode of ['old-off','new-off','new-on'])for(const width of [320,768,1280]) {
    const enabled=mode==='new-on',context=await browser.newContext({javaScriptEnabled:enabled,viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[],api=[];let documents=0;
    const html=mode==='old-off'?original.replace(/<noscript>[\s\S]*?<\/noscript>/g,''):original;
    assert.ok(mode!=='old-off'||html!==original);
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html'){documents++;return route.fulfill({contentType:'text/html',body:html});}
      if(['nxlffnplqdobfqxogmxo.supabase.co','api.openalex.org','api.crossref.org'].includes(u.hostname)){
        api.push(u.href);return json(u.hostname==='api.openalex.org'?{results:[]}:u.hostname==='api.crossref.org'?{message:{items:[]}}:[]);
      }
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?keep=fixture&q=Giza');
    if(mode==='old-off'){
      assert.equal(await page.getByRole('searchbox').isVisible(),true,'baseline leaves inactive search visible');
      assert.equal(await page.locator('#archive-status').isVisible(),true);assert.match(await page.locator('#archive-status').textContent(),/Loading/);assert.equal(await page.getByRole('heading',{name:'Search needs JavaScript'}).count(),0);
    } else if(!enabled) {
      assert.equal(await page.getByRole('heading',{name:'Search needs JavaScript',exact:true}).isVisible(),true);
      assert.equal(await page.locator('#script-help p').textContent(),'JavaScript is disabled in this browser. Enable it, then reload this page to search published cases and scholarly indexes.');
      for(const selector of ['.skip-search','#search','#archive-status','#live-research','#search-context'])assert.equal(await page.locator(selector).isVisible(),false,'hide inactive element '+selector);
      assert.equal(await page.locator('header nav a').count(),6);
      const reload=page.getByRole('link',{name:'Reload this page',exact:true}),r=await reload.boundingBox();assert.ok(r.height>=44&&r.x>=0&&r.x+r.width<=width);
      const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
      assert.ok(nodes.some(n=>!n.ignored&&n.role?.value==='link'&&n.name?.value==='Reload this page'));assert.equal(nodes.filter(n=>!n.ignored&&n.role?.value==='searchbox').length,0);
      for(let tab=0;tab<12;tab++){await page.keyboard.press('Tab');if(await reload.evaluate(el=>el===document.activeElement))break;}
      assert.equal(await reload.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      await Promise.all([page.waitForNavigation({waitUntil:'load'}),page.keyboard.press('Enter')]);
      assert.equal(documents,2,'reload works without page scripts');assert.equal(new URL(page.url()).searchParams.get('q'),'Giza');assert.equal(new URL(page.url()).searchParams.get('keep'),'fixture');assert.equal(await page.getByRole('heading',{name:'Search needs JavaScript'}).isVisible(),true,'reload does not imply scripting has been enabled');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
    } else {
      await page.waitForFunction(()=>document.getElementById('live-status').textContent.startsWith('0 records returned'));
      assert.equal(await page.getByRole('heading',{name:'Search needs JavaScript'}).count(),0);assert.equal(await page.getByRole('link',{name:'Reload this page'}).count(),0);
      assert.equal(await page.getByRole('searchbox').isVisible(),true);assert.equal(await page.locator('#archive-status').isVisible(),true);assert.equal(api.length,3);
    }
    if(!enabled)assert.deepEqual(api,[],'disabled scripts send no case/provider requests');assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: nine script-availability cases at 320/768/1280px reproduce inactive controls/permanent Loading without scripts, verify new native fallback heading/instructions/44px Tab-Enter reload with query preservation and no API requests, hide inactive search/loading/skip target, and keep enabled search/provider initialization free of fallback content.');
  const emptyInputReset="q.addEventListener('input',e=>{if(!e.isComposing&&q.value==='')search('')});";
  for(const oldClear of [true,false])for(const pending of [true,false])for(const method of ['Escape','Backspace'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[],requests=[];let release,started;
    const gate=new Promise(resolve=>release=resolve),allStarted=new Promise(resolve=>started=resolve);
    const html=oldClear?original.replace(emptyInputReset,''):original;assert.ok(!oldClear||html!==original);
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',async route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:html});
      if(['nxlffnplqdobfqxogmxo.supabase.co','api.openalex.org','api.crossref.org'].includes(u.hostname)) {
        requests.push(u.href);if(requests.length===3)started();if(pending)await gate;
        if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co')return json([{id:'giza',title:'Giza'}]);
        return json(u.hostname==='api.openalex.org'?{results:[{id:'giza-source',display_name:'Giza source',doi:'https://doi.org/10.fixture/giza'}]}:{message:{items:[]}});
      }
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    const responses=['nxlffnplqdobfqxogmxo.supabase.co','api.openalex.org','api.crossref.org'].map(host=>page.waitForResponse(r=>new URL(r.url()).hostname===host));
    await page.goto('https://search.example/global-search.html?keep=fixture&q=Giza#retained');await allStarted;
    if(!pending)await page.waitForFunction(()=>document.querySelector('#results h3 a')&&document.querySelector('#live-results h3 a'));
    const input=page.getByRole('searchbox',{name:'What are you investigating?'});await input.click();
    if(method==='Backspace')await page.keyboard.press('ControlOrMeta+A');await page.keyboard.press(method);
    assert.equal(await input.inputValue(),'');assert.equal(await input.evaluate(el=>el===document.activeElement),true);
    if(pending)release();await Promise.all(responses);
    if(oldClear){
      await page.waitForFunction(()=>document.querySelector('#results h3 a')&&document.querySelector('#live-results h3 a'));
      assert.equal(new URL(page.url()).searchParams.get('q'),'Giza');assert.equal(await page.locator('#results h3 a').textContent(),'Giza','baseline keeps stale matches despite empty field');
    } else {
      await page.waitForFunction(()=>document.getElementById('archive-status').textContent.includes('published cases loaded'));
      assert.equal(await page.locator('#results h3 a').count(),0);assert.equal(await page.locator('#live-results .result').count(),0);
      assert.equal(await page.locator('#live-status').textContent(),'Enter a search to retrieve live scholarly results.');
      assert.equal(new URL(page.url()).searchParams.has('q'),false);
      assert.equal(new URL(await page.locator('#sources a').first().getAttribute('href')).searchParams.get('q'),'public records');
      assert.equal(new URL(page.url()).searchParams.get('keep'),'fixture');assert.equal(new URL(page.url()).hash,'#retained');
      await page.keyboard.insertText('Alpha');assert.equal(requests.length,3,'new typing remains submission-only');assert.equal(new URL(page.url()).searchParams.has('q'),false);
      assert.equal(await input.evaluate(el=>el===document.activeElement),true);assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    }
    assert.equal(requests.length,3,'native clearing does not fetch');assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 24 old/new native-empty cases at 320/768/1280px reproduce stale results/query after Escape or select-all Backspace, with ready/pending data. Fixed empty input resets archive/scholarly results/status/provider links and URL query, ignores late replies, retains focus/other URL state, and sends no requests while clearing or typing a new unsubmitted term.');
  const safeLimit=String.raw`term.trim().slice(0,300).replace(/[\uD800-\uDBFF]$/,'')`;
  for(const oldLimit of [true,false])for(const tail of ['🌍','𐎀'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[],sent=[];let archives=0;
    const prefix='a'.repeat(299),inside='b'.repeat(298)+tail;
    const html=oldLimit?original.replace(safeLimit,'term.trim().slice(0,300)'):original;
    assert.ok(!oldLimit||html!==original,'old fixture restores original UTF-16 slicing');
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:html});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){archives++;return json([{id:'prefix',title:prefix},{id:'inside',title:inside}]);}
      if(u.hostname==='api.openalex.org'||u.hostname==='api.crossref.org'){
        sent.push(u.searchParams.get(u.hostname==='api.openalex.org'?'search':'query'));
        return json(u.hostname==='api.openalex.org'?{results:[]}:{message:{items:[]}});
      }
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    const errorEvent=oldLimit?page.waitForEvent('pageerror'):null;
    await page.goto('https://search.example/global-search.html?q='+encodeURIComponent(prefix+tail));
    if(oldLimit){await errorEvent;assert.match(errors.join(' '),/URI malformed|malformed URI/i);assert.equal(archives,0);assert.deepEqual(sent,[]);}
    else {
      await page.waitForFunction(()=>document.getElementById('live-status').textContent.startsWith('0 records returned')&&document.querySelector('#results h3 a'));
      const input=page.getByRole('searchbox',{name:'What are you investigating?'});
      assert.equal(await input.inputValue(),prefix);assert.equal(new URL(page.url()).searchParams.get('q'),prefix);
      assert.deepEqual(sent,[prefix,prefix]);assert.equal(await page.locator('#results h3 a').textContent(),prefix);assert.equal(await page.locator('#sources a').count(),9);
      assert.equal(new URL(await page.locator('#sources a').first().getAttribute('href')).searchParams.get('q'),prefix);
      await input.click();await page.keyboard.press('ControlOrMeta+A');await page.keyboard.insertText(inside);assert.equal(await input.inputValue(),inside,'complete pair within 300 UTF-16 units is preserved');
      await input.press('Enter');await page.waitForFunction(()=>document.querySelector('#results h3 a')?.getAttribute('href')==='./paper-trails.html#case-inside');
      await page.waitForFunction(()=>document.getElementById('live-status').textContent.startsWith('0 records returned'));
      assert.deepEqual(sent,[prefix,prefix,inside,inside]);assert.equal(new URL(page.url()).searchParams.get('q'),inside);
      assert.equal(await input.evaluate(el=>el===document.activeElement),true);assert.equal(archives,1);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
      assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);assert.deepEqual(errors,[]);
    }
    assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 12 old/new Unicode boundary scenarios at 320/768/1280px reproduce URIError preventing archive/provider initialization when a limit splits an emoji or Ugaritic character. Fixed URL queries retain a complete 299-unit prefix consistently across input/URL/archive/provider requests/links; native insertion/Enter preserves a complete supplementary character within the 300-unit limit with focus, nine links, one archive request and no overflow/storage/page errors.');
  for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),sent=[],errors=[],unexpected=[];
    const initial='a'.repeat(300),typed='x'.repeat(300);
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:original});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co')return json([{id:'long',title:initial}]);
      if(u.hostname==='api.openalex.org'||u.hostname==='api.crossref.org') {
        sent.push(u.searchParams.get(u.hostname==='api.openalex.org'?'search':'query'));
        return json(u.hostname==='api.openalex.org'?{results:[]}:{message:{items:[]}});
      }
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?campaign=fixture&q='+encodeURIComponent('  '+initial+'TAIL  '));
    await page.waitForFunction(()=>document.getElementById('live-status').textContent.startsWith('0 records returned')&&document.querySelector('#results h3 a'));
    const input=page.getByRole('searchbox',{name:'What are you investigating?'});
    assert.equal(await input.inputValue(),initial);assert.deepEqual(sent,[initial,initial]);
    assert.equal(new URL(page.url()).searchParams.get('q'),initial);assert.equal(new URL(page.url()).searchParams.get('campaign'),'fixture');
    assert.equal(await page.locator('#results h3 a').textContent(),initial);
    assert.equal(new URL(await page.locator('#sources a').first().getAttribute('href')).searchParams.get('q'),initial);
    assert.equal(await input.getAttribute('maxlength'),'300');
    assert.equal(await page.locator('#search-context').textContent(),'Submitted search: '+initial);const labelBox=await page.locator('#search-context').boundingBox();assert.ok(labelBox.x>=0&&labelBox.x+labelBox.width<=width);assert.equal(await page.locator('#search-context').evaluate(el=>el.scrollWidth<=el.clientWidth),true,'unbroken 300-unit context wraps within viewport');
    await input.click();await page.keyboard.press('ControlOrMeta+A');await page.keyboard.insertText(typed+'TAIL');
    assert.equal(await input.inputValue(),typed,'native insertion stops at the visible 300-character limit');assert.equal(sent.length,2,'editing alone does not query providers');
    await input.press('Enter');await page.waitForFunction(()=>document.getElementById('archive-status').textContent.startsWith('0 matching cases'));
    await page.waitForFunction(()=>document.getElementById('live-status').textContent.startsWith('0 records returned'));
    assert.deepEqual(sent,[initial,initial,typed,typed]);assert.equal(new URL(page.url()).searchParams.get('q'),typed);
    assert.equal(await input.evaluate(el=>el===document.activeElement),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: three 300-character query scenarios at 320/768/1280px normalize padded overlong URL terms consistently across input, URL, archive and provider queries/links; retain unrelated URL state; native insertion respects maxlength and Enter submits exact retained terms without requests during editing, overflow, storage or page errors.');
  for(const method of ['Enter','pointer'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[],requests=[];let documents=0;
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html'){documents++;return route.fulfill({contentType:'text/html',body:original});}
      if(u.origin==='https://search.example'&&u.pathname==='/paper-trails.html')return route.fulfill({contentType:'text/html',body:'<h1>Isolated published case</h1>'});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){requests.push(u.href);return json([{id:'fixture',title:'fixture case'}]);}
      if(u.hostname==='api.openalex.org'){requests.push(u.href);return json({results:Array.from({length:16},(_,i)=>({id:'source-'+i,display_name:'fixture scholarly '+i,doi:'https://doi.org/10.fixture/'+i}))});}
      if(u.hostname==='api.crossref.org'){requests.push(u.href);return json({message:{items:[]}});}
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?q=fixture');
    await page.waitForFunction(()=>document.querySelector('#results h3 a')&&document.querySelectorAll('#live-results h3 a').length===16);
    assert.equal(await page.locator('#results').getAttribute('aria-live'),null);
    assert.equal(await page.locator('#live-results').getAttribute('aria-live'),null);
    const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
    const polite=nodes.filter(n=>!n.ignored&&n.properties?.some(p=>p.name==='live'&&p.value?.value==='polite'));
    assert.equal(polite.length,2,'only the two concise status summaries are polite live regions');
    assert.ok(polite.every(n=>n.role?.value==='status'),'full result lists are not announcement regions');
    for(const id of ['live-status','archive-status']) {
      const expected=await page.locator('#'+id).textContent();
      assert.ok(polite.some(n=>(n.childIds||[]).some(child=>nodes.find(c=>c.nodeId===child)?.name?.value===expected)),'native polite status retains current '+id+' summary');
    }
    for(let i=0;i<16;i++)assert.ok(nodes.some(n=>!n.ignored&&n.role?.value==='heading'&&n.name?.value==='fixture scholarly '+i+' ↗'),'scholarly heading remains accessible outside live regions');
    assert.ok(nodes.some(n=>!n.ignored&&n.role?.value==='link'&&n.name?.value==='fixture case'),'archive case remains accessible outside live regions');
    const before=requests.length,archive=await page.locator('#archive-status').textContent();
    const jump=page.getByRole('link',{name:'Jump to published case matches',exact:true});
    if(method==='Enter') {
      await page.keyboard.press('Tab');await page.keyboard.press('Enter');
      for(let tab=0;tab<4;tab++){await page.keyboard.press('Tab');if(await jump.evaluate(el=>el===document.activeElement))break;}
      assert.equal(await jump.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);await page.keyboard.press('Enter');
    } else await jump.click();
    assert.equal(new URL(page.url()).hash,'#archive-results');assert.equal(new URL(page.url()).searchParams.get('q'),'fixture');
    const panel=page.getByRole('region',{name:'Published case matches',exact:true});assert.equal(await panel.evaluate(el=>el===document.activeElement),true);
    if(method==='Enter')assert.equal(await panel.evaluate(el=>el.matches(':focus-visible')),true);
    assert.equal(await panel.getAttribute('tabindex'),'-1');const r=await panel.boundingBox(),heading=await page.locator('#archive-heading').boundingBox();
    console.log('ARCHIVE-JUMP alignment',width,method,JSON.stringify({panelY:r.y,headingY:heading.y}));
    assert.ok(r.y>=-1&&r.y<900&&heading.y>=0&&heading.y+heading.height<=900,'target heading fully visible; panel alignment allows one CSS pixel of native scroll rounding: '+JSON.stringify(r));
    const j=await jump.boundingBox();assert.ok(j.height>=44&&j.x>=0&&j.x+j.width<=width,'visible jump target fits');
    assert.equal(await page.locator('#q').inputValue(),'fixture');assert.equal(await page.locator('#archive-status').textContent(),archive);assert.equal(await page.locator('#live-results h3 a').count(),16);assert.equal(requests.length,before);assert.equal(documents,1);
    await page.keyboard.press('Tab');assert.equal(await page.locator('#results h3 a').evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'next Tab enters archive result rather than scholarly links');
    await Promise.all([page.waitForURL('https://search.example/paper-trails.html#case-fixture'),page.keyboard.press('Enter')]);assert.equal(await page.getByRole('heading',{name:'Isolated published case'}).count(),1);
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: six archive-jump scenarios at 320/768/1280px use native Enter or pointer to bypass 16 scholarly links, focus/scroll named case region, and Tab/Enter into the exact isolated case. Jump target fits at 44px, query/results/status retained. Native AX exposes exactly two polite status summaries while all 16 scholarly headings and the case link remain accessible; no request/reload/page error/unexpected requests.');
  for(const failed of ['OpenAlex','Crossref'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[],requests=[];
    let recover=false;
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=(body,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:original});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co')return json([]);
      const provider=u.hostname==='api.openalex.org'?'OpenAlex':u.hostname==='api.crossref.org'?'Crossref':null;
      if(provider){requests.push(u.href);if(!recover&&provider===failed)return json({},500);return json(provider==='OpenAlex'?{results:[{id:'openalex-fixture',display_name:'OpenAlex fixture',doi:'https://doi.org/10.fixture/openalex'}]}:{message:{items:[{DOI:'crossref-fixture',title:['Crossref fixture'],URL:'https://doi.org/10.fixture/crossref'}]}});}
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html');await page.locator('#q').fill('fixture');await page.locator('#q').press('Enter');
    await page.waitForFunction(()=>document.getElementById('live-status').textContent.startsWith('1 records returned'));
    const expected='1 records returned from 1 scholarly indexes · metadata not independently verified · Partial coverage: '+failed+' unavailable for this search.';
    assert.equal(await page.locator('#live-status').textContent(),expected);
    assert.equal(await page.locator('#live-results h3 a').textContent(),(failed==='OpenAlex'?'Crossref':'OpenAlex')+' fixture ↗');
    assert.equal(await page.locator('#live-results .empty').count(),0);assert.equal(await page.locator('#sources a').count(),9);
    assert.equal(await page.locator('#q').evaluate(el=>el===document.activeElement),true);assert.equal(new URL(page.url()).searchParams.get('q'),'fixture');
    const box=await page.locator('#live-status').boundingBox();assert.ok(box.height>0&&box.x>=0&&box.x+box.width<=width);
    const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
    const status=nodes.find(n=>!n.ignored&&n.role?.value==='status'&&(n.childIds||[]).some(id=>nodes.find(c=>c.nodeId===id)?.name?.value===expected));
    assert.ok(status,'native status contains explicit partial-coverage text');assert.equal(requests.length,2);
    recover=true;await page.locator('#q').press('Enter');
    await page.waitForFunction(()=>document.getElementById('live-status').textContent.startsWith('2 records returned'));
    assert.equal(await page.locator('#live-status').textContent(),'2 records returned from 2 scholarly indexes · metadata not independently verified','recovered search clears partial warning');
    assert.equal(await page.locator('#live-results h3 a').count(),2);assert.equal(requests.length,4);
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: six partial-coverage scenarios at 320/768/1280px identify either failing index in visible/native status while retaining successful records, discovery links, query/focus and viewport fit. Native Enter retry restores both indexes and removes warning, with exactly two requests per search and no storage/page errors/unexpected requests.');
  for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[];
    const publisher='a'.repeat(60)+'.'+'b'.repeat(60)+'.'+'c'.repeat(60)+'.example.org';
    const destinations=['https://doi.org/10.fixture/record','http://'+publisher+'/paper?fixture=private-path'];
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:original});
      if(destinations.includes(u.href))return route.fulfill({contentType:'text/html',body:'<h1>Isolated source</h1>'});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co')return json([]);
      if(u.hostname==='api.openalex.org')return json({results:[{id:'doi-fixture',display_name:'DOI fixture',doi:destinations[0],publication_date:'2026-01-01'},{id:'unsafe-fixture',display_name:'Unsafe fixture',doi:'javascript:alert(1)'},{id:'malformed-fixture',display_name:'Malformed fixture',doi:'not a URL'}]});
      if(u.hostname==='api.crossref.org')return json({message:{items:[{DOI:'publisher-fixture',title:['Publisher fixture'],URL:destinations[1]}]}});
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?q=fixture');
    await page.waitForFunction(()=>document.querySelectorAll('#live-results .result').length===4);
    const metadata=await page.locator('#live-results .result small').allTextContents();
    assert.equal(metadata[0],'OpenAlex · 2026-01-01 · Link destination: doi.org · Record ID: https://doi.org/10.fixture/record');
    assert.equal(metadata[1],'OpenAlex · Date not supplied · Source link unavailable · Record ID: javascript:alert(1)');assert.equal(metadata[2],'OpenAlex · Date not supplied · Source link unavailable · Record ID: not a URL');
    assert.equal(metadata[3],'Crossref · Date not supplied · Link destination: '+publisher+' · Record ID: publisher-fixture');
    assert.equal(await page.locator('#live-results h3 a').count(),2,'unsafe and malformed URLs stay unlinked');
    assert.equal(await page.locator('#live-results').innerText().then(t=>t.includes('private-path')),false,'path/query not added to preview');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false,'long hostname wraps');
    for(const href of destinations) {
      const link=page.locator('#live-results a[href="'+href+'"]');
      const ids=(await link.getAttribute('aria-describedby')).split(' ');assert.equal(ids[0],'external-tab-note');assert.equal(ids.length,2);
      const visible=await page.locator('#'+ids[1]).textContent();
      const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
      const native=nodes.find(n=>!n.ignored&&n.role?.value==='link'&&n.name?.value===(href===destinations[0]?'DOI fixture ↗':'Publisher fixture ↗'));
      assert.equal(native.description?.value,'Scholarly source and external discovery links open in a new tab. '+visible);
      assert.ok(visible.includes(new URL(href).hostname),'focused link context identifies its own destination');
      for(let tab=0;tab<20;tab++){await page.keyboard.press('Tab');if(await link.evaluate(el=>el===document.activeElement))break;}
      assert.equal(await link.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      const opened=context.waitForEvent('page');await page.keyboard.press('Enter');const child=await opened;await child.waitForLoadState();
      assert.equal(child.url(),href);assert.equal(await child.getByRole('heading',{name:'Isolated source'}).count(),1);assert.equal(await child.evaluate(()=>window.opener),null);await child.close();
      assert.equal(new URL(page.url()).searchParams.get('q'),'fixture');
    }
    const beforeIds=await page.locator('#live-results small').evaluateAll(nodes=>nodes.map(n=>n.id));
    await page.locator('#q').fill('next fixture');await page.locator('#q').press('Enter');
    await page.waitForFunction(old=>{const nodes=[...document.querySelectorAll('#live-results small')];return nodes.length===4&&nodes.every(n=>!old.includes(n.id));},beforeIds);
    assert.equal(await page.locator('#live-results').evaluate(el=>{
      const ids=[...el.querySelectorAll('small')].map(n=>n.id);
      return new Set(ids).size===ids.length&&[...el.querySelectorAll('a')].every(a=>a.getAttribute('aria-describedby').split(' ').every(id=>document.querySelectorAll('[id="'+id+'"]').length===1));
    }),true,'new query has unique, resolved descriptions without stale IDs');
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: three source-host preview cases at 320/768/1280px verify DOI/publisher hostnames with preserved provider/date metadata, long-host wrapping and no path/query display. Unsafe/malformed sources stay unlinked without destination labels; native link descriptions include matching visible provider/date/hostname plus new-tab notice, retain titles as names, and resolve uniquely after a new query; Tab/Enter opens exact isolated HTTP/HTTPS URLs with null opener and preserved parent query; no storage/page errors/unexpected requests.');
  const navRule='header nav a{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:0 8px}';
  const navDestinations=[['Globe','/homepage-v2-preview.html'],['Magazine','/investigation-reader.html'],['Start Here','/first-investigation-guide.html'],['Paper Trails','/paper-trails.html'],['Connections','/connection-explorer.html'],['Workspace','/index.html?workspace=1']];
  for(const oldTargets of [true,false])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[];
    page.on('pageerror',e=>errors.push(e.message));
    const html=oldTargets?original.replace(navRule,''):original;
    assert.ok(!oldTargets||html!==original);
    await context.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:html});
      if(navDestinations.some(([,path])=>u.href==='https://search.example'+path))return route.fulfill({contentType:'text/html',body:'<h1>Isolated navigation destination</h1>'});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co')return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'[]'});
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html');
    const sizes=await page.locator('header nav a').evaluateAll(links=>links.map(a=>{const r=a.getBoundingClientRect();return {width:r.width,height:r.height,left:r.left,right:r.right}}));
    assert.equal(sizes.length,6);
    if(oldTargets)assert.ok(sizes.every(r=>r.height<44),'baseline reproduces short targets');
    else {
      for(const r of sizes)assert.ok(r.width>=44&&r.height>=44&&r.left>=0&&r.right<=width,'targets fit viewport at enhanced size');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
      for(const [label,path] of navDestinations) {
        await page.goto('https://search.example/global-search.html');
        const link=page.locator('header nav').getByRole('link',{name:label,exact:true});
        assert.equal(await link.getAttribute('href'),'./'+path.slice(1));
        for(let tab=0;tab<9;tab++){await page.keyboard.press('Tab');if(await link.evaluate(el=>el===document.activeElement))break;}
        assert.equal(await link.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
        await Promise.all([page.waitForURL('https://search.example'+path),page.keyboard.press('Enter')]);
        assert.equal(await page.getByRole('heading',{name:'Isolated navigation destination'}).count(),1);
      }
      await page.goto('https://search.example/global-search.html');
      const globe=page.locator('header nav').getByRole('link',{name:'Globe',exact:true});
      await Promise.all([page.waitForURL('https://search.example/homepage-v2-preview.html'),globe.click({position:{x:2,y:2}})]);
      assert.equal(await page.getByRole('heading',{name:'Isolated navigation destination'}).count(),1,'new padded hit area activates native link');
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: six old/new navigation scenarios at 320/768/1280px reproduce short targets and verify all six links at least 44x44 with no overflow. Native Tab/focus-visible/Enter reaches every exact isolated destination; padded Globe pointer activation works, hrefs unchanged and no page errors/unexpected requests.');
  for(const pending of [false,true])for(const method of ['Enter','Space','pointer'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[],requests=[];
    let release;const gate=new Promise(resolve=>release=resolve);if(!pending)release();
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',async route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:original});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'){requests.push(u.href);await gate;return json([{id:'fixture',title:'fixture case'},{id:'alpha',title:'Alpha case'}]);}
      if(u.hostname==='api.openalex.org'||u.hostname==='api.crossref.org') {
        requests.push(u.href);await gate;
        return json(u.hostname==='api.openalex.org'?{results:[{id:'https://openalex.org/Wfixture',display_name:'fixture source'}]}:{message:{items:[]}});
      }
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?workspace=keep&q=fixture#q');
    if(pending)await page.waitForFunction(()=>document.getElementById('live-status').textContent.startsWith('Searching'));
    else await page.waitForFunction(()=>document.querySelector('#results h3 a')&&document.querySelector('#live-results h3 a'));
    const before=requests.length;assert.equal(before,3);
    await page.locator('#q').fill('fixture');
    const clear=page.getByRole('button',{name:'Clear search',exact:true});
    if(method==='pointer')await clear.click();
    else {
      await page.keyboard.press('Tab');await page.keyboard.press('Tab');
      assert.equal(await clear.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      await page.keyboard.press(method==='Space'?'Space':'Enter');
    }
    assert.equal(await page.locator('#q').inputValue(),'');
    assert.equal(await page.locator('#q').evaluate(el=>el===document.activeElement),true);
    assert.equal(new URL(page.url()).searchParams.has('q'),false);assert.equal(new URL(page.url()).searchParams.get('workspace'),'keep');assert.equal(new URL(page.url()).hash,'#q');
    assert.equal(await page.locator('#results h3 a,#live-results h3 a').count(),0);
    assert.equal(await page.locator('#live-status').textContent(),'Enter a search to retrieve live scholarly results.');
    const box=await clear.boundingBox();assert.ok(box.height>=44&&box.x>=0&&box.x+box.width<=width);
    assert.equal(await page.locator('#sources a').count(),9);
    for(const href of await page.locator('#sources a').evaluateAll(links=>links.map(a=>a.href)))assert.ok(href.includes('public%20records'));
    if(pending) {
      const responses=Promise.all(['api.openalex.org','api.crossref.org'].map(host=>page.waitForResponse(r=>new URL(r.url()).hostname===host)));
      release();await responses;
    }
    await page.waitForFunction(()=>document.getElementById('archive-status').textContent.startsWith('2 published cases loaded'));
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await page.locator('#results h3 a,#live-results h3 a').count(),0,'late responses do not restore cleared results');
    assert.equal(await page.locator('#live-status').textContent(),'Enter a search to retrieve live scholarly results.');
    assert.equal(requests.length,before,'clear sends no request and does not reload archive');
    await page.locator('#q').fill('Alpha');await page.locator('#q').press('Enter');
    await page.waitForFunction(()=>document.querySelector('#results h3 a')?.textContent==='Alpha case'&&document.getElementById('live-status').textContent.startsWith('1 records returned'));
    assert.equal(new URL(page.url()).searchParams.get('q'),'Alpha');assert.equal(requests.length,5);
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 18 clear-search cases at 320/768/1280px use native Tab/Enter, Space and pointer with ready or pending data. Clear resets input/results/status/query/provider links, retains unrelated URL state, returns input focus, fits a 44px target, sends no request, ignores late replies and supports a subsequent search; no storage/page errors/unexpected requests.');
  const noMatches='No results returned by the available scholarly indexes. Try broader search terms.';
  const unavailable='No scholarly records could be retrieved. External discovery links remain available below.';
  for(const oldEmpty of [true,false])for(const outcome of ['both-failed','one-empty','both-empty'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[],unexpected=[];
    page.on('pageerror',e=>errors.push(e.message));
    const html=oldEmpty?original.replace('available?"'+noMatches+'":"'+unavailable+'"','"'+noMatches+'"'):original;
    assert.ok(!oldEmpty||html!==original,'baseline reverses only empty-result wording');
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=(body,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:html});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co')return json([]);
      if(u.hostname==='api.openalex.org'||u.hostname==='api.crossref.org') {
        if(outcome==='both-failed'||(outcome==='one-empty'&&u.hostname==='api.crossref.org'))return json({},500);
        return json(u.hostname==='api.openalex.org'?{results:[]}:{message:{items:[]}});
      }
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html');
    await page.locator('#q').fill('fixture');await page.locator('#q').press('Enter');
    await page.waitForFunction(()=>/records returned|APIs unavailable/.test(document.getElementById('live-status').textContent));
    assert.equal(await page.locator('#live-results .empty').textContent(),!oldEmpty&&outcome==='both-failed'?unavailable:noMatches);
    const status=await page.locator('#live-status').textContent();
    if(outcome==='both-failed')assert.equal(status,'Live scholarly APIs unavailable right now. Try external discovery links below.');
    else assert.ok(status.startsWith('0 records returned from '+(outcome==='one-empty'?1:2)+' scholarly indexes'));
    assert.equal(status.includes('Partial coverage: Crossref unavailable for this search.'),outcome==='one-empty','partial warning also covers responding-but-empty index');
    assert.equal(await page.locator('#live-status').getAttribute('role'),'status');
    assert.equal(await page.locator('#live-results h3 a').count(),0);
    assert.equal(await page.locator('#sources a').count(),9);
    for(const href of await page.locator('#sources a').evaluateAll(links=>links.map(a=>a.href)))assert.ok(href.includes('fixture'));
    assert.equal(new URL(page.url()).searchParams.get('q'),'fixture');
    assert.equal(await page.locator('#q').evaluate(el=>el===document.activeElement),true);
    const r=await page.locator('#live-results .empty').boundingBox();assert.ok(r.height>0&&r.x>=0&&r.x+r.width<=width,'empty feedback fits viewport');
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 18 old/new scholarly empty-state scenarios at 320/768/1280px reproduce misleading no-match advice on total failure and verify retrieval-unavailable wording only when both indexes fail; one/two responding empty indexes retain no-match advice. Native Enter preserves query/focus, nine discovery links and status role; feedback fits with no storage/page errors/unexpected requests.');
  const tabNotice='Scholarly source and external discovery links open in a new tab.';
  for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),errors=[],unexpected=[];
    context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
    const destinations=['https://doi.org/10.fixture/record','https://scholar.google.com/scholar?q=fixture'];
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:original});
      if(destinations.includes(u.href))return route.fulfill({contentType:'text/html',body:'<h1>Isolated external destination</h1>'});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co')return json([{id:'fixture',title:'fixture case'}]);
      if(u.hostname==='api.openalex.org')return json({results:[{id:'fixture',display_name:'fixture source',doi:destinations[0]}]});
      if(u.hostname==='api.crossref.org')return json({message:{items:[]}});
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    const page=await context.newPage();await page.goto('https://search.example/global-search.html?q=fixture');
    await page.waitForFunction(()=>document.querySelector('#results h3 a')&&document.querySelector('#live-results h3 a'));
    const hint=page.locator('#external-tab-note');assert.equal(await hint.textContent(),tabNotice);
    const r=await hint.boundingBox();assert.ok(r.height>0&&r.x>=0&&r.x+r.width<=width,'new-tab notice fits viewport');
    const cdp=await context.newCDPSession(page),{nodes}=await cdp.send('Accessibility.getFullAXTree');
    assert.equal(nodes.filter(n=>!n.ignored&&n.role?.value==='link'&&n.description?.value===tabNotice).length,9,'nine provider links retain standalone new-tab description');
    assert.equal(nodes.find(n=>!n.ignored&&n.role?.value==='link'&&n.name?.value==='fixture source ↗').description?.value,tabNotice+' OpenAlex · Date not supplied · Link destination: doi.org · Record ID: https://doi.org/10.fixture/record','scholarly source also describes its own metadata');
    assert.equal(await page.locator('#results small').textContent(),'Case · #fixture · Case ID: fixture');assert.equal(nodes.find(n=>!n.ignored&&n.role?.value==='link'&&n.name?.value==='fixture case').description?.value,'Case · #fixture · Case ID: fixture','internal link describes its case metadata without a new-tab notice');
    assert.equal(await page.locator('#results h3 a').getAttribute('target'),null);
    const before=await page.locator('#results,#live-results').allTextContents(),status=await page.locator('#archive-status').textContent();
    for(const href of destinations) {
      const link=page.locator('a[href="'+href+'"]');
      for(let tab=0;tab<25;tab++) {await page.keyboard.press('Tab');if(await link.evaluate(el=>el===document.activeElement))break;}
      assert.equal(await link.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      const opened=context.waitForEvent('page');await page.keyboard.press('Enter');const child=await opened;await child.waitForLoadState();
      assert.equal(child.url(),href);assert.equal(await child.getByRole('heading',{name:'Isolated external destination'}).count(),1);
      assert.equal(await child.evaluate(()=>window.opener),null);await child.close();
      assert.equal(page.url(),'https://search.example/global-search.html?q=fixture');
      assert.deepEqual(await page.locator('#results,#live-results').allTextContents(),before);assert.equal(await page.locator('#archive-status').textContent(),status);
    }
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: three new-tab scenarios at 320/768/1280px verify fitting visible notice and native descriptions for nine provider links plus one scholarly source; native Tab/Enter opens exact isolated DOI/provider destinations with null opener and preserved parent query/results/status. Internal case remains same-tab with case metadata instead of a new-tab description; no storage/errors/unexpected requests.');
  const longTitle='fixture'+'W'.repeat(800),longAuthor='A'.repeat(600),longCategory='C'.repeat(500),longSummary='S'.repeat(500);
  for(const oldWrap of [true,false])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();
    const errors=[],unexpected=[];
    page.on('pageerror',e=>errors.push(e.message));
    const html=oldWrap?original.replace('.panel{min-width:0;border:','.panel{border:').replace('.result{overflow-wrap:anywhere;padding:','.result{padding:'):original;
    await context.route('**/*',route=>{
      const u=new URL(route.request().url()),json=body=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:html});
      if(u.origin==='https://search.example'&&u.pathname==='/paper-trails.html')return route.fulfill({contentType:'text/html',body:'<h1>Isolated paper trail</h1>'});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co')return json([{id:'long-case',title:longTitle,category:longCategory,summary:longSummary}]);
      if(u.hostname==='api.openalex.org')return json({results:[{id:'https://openalex.org/Wfixture',display_name:longTitle,publication_date:'2026-01-01',doi:'https://doi.org/10.fixture/record',authorships:[{author:{display_name:longAuthor}}]}]});
      if(u.hostname==='api.crossref.org')return json({message:{items:[]}});
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html?q=fixture');
    await page.waitForFunction(()=>document.querySelector('#results h3 a')&&document.querySelector('#live-results h3 a'));
    assert.equal(await page.locator('#results h3 a').textContent(),longTitle);
    assert.equal(await page.locator('#live-results h3 a').textContent(),longTitle+' ↗');
    assert.equal(await page.locator('#live-results .result p').textContent(),longAuthor);
    assert.equal(await page.locator('#results .result p').textContent(),longSummary.slice(0,320),'existing summary preview length preserved');
    assert.equal(await page.locator('#results .result small').textContent(),longCategory+' · #long-case · Case ID: long-case');
    assert.equal(await page.locator('#live-results h3 a').getAttribute('href'),'https://doi.org/10.fixture/record');
    const overflow=await page.evaluate(()=>({page:document.documentElement.scrollWidth>document.documentElement.clientWidth,panels:[...document.querySelectorAll('.panel')].some(el=>el.scrollWidth>el.clientWidth+1)}));
    if(oldWrap)assert.ok(overflow.page||overflow.panels,'baseline reproduces long-text overflow');
    else {
      assert.deepEqual(overflow,{page:false,panels:false},'wrapped results fit viewport/panels');
      await page.keyboard.press('Tab');await page.keyboard.press('Enter');
      for(let tab=0;tab<6;tab++){await page.keyboard.press('Tab');if(await page.locator('#live-results h3 a').evaluate(el=>el===document.activeElement))break;}
      assert.equal(await page.locator('#live-results h3 a').evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      await page.keyboard.press('Tab');assert.equal(await page.locator('#results h3 a').evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      await Promise.all([page.waitForURL('https://search.example/paper-trails.html#case-long-case'),page.keyboard.press('Enter')]);assert.equal(page.url(),'https://search.example/paper-trails.html#case-long-case');
      assert.equal(await page.getByRole('heading',{name:'Isolated paper trail'}).count(),1);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: six old/new long-result scenarios reproduce overflow and verify panel/page fit at 320/768/1280px. Full archive/scholarly titles, author/category, existing summary preview and hrefs retained; native Tab focus and Enter open exact isolated case destination, no errors/unexpected requests.');
  for(const initial of ['', 'Giza'])for(const method of ['Enter','pointer'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();
    const errors=[],unexpected=[],apiRequests=[];let documents=0;
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html'){documents++;return route.fulfill({contentType:'text/html',body:original})}
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'||u.hostname==='api.openalex.org'||u.hostname==='api.crossref.org') {
        apiRequests.push(u.href);return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:u.hostname==='api.openalex.org'?'{"results":[]}':u.hostname==='api.crossref.org'?'{"message":{"items":[]}}':'[]'});
      }
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html'+(initial?'?q='+initial:''));
    await page.waitForFunction(()=>document.getElementById('archive-status').textContent.includes('published case'));
    if(initial)await page.waitForFunction(()=>document.getElementById('live-status').textContent.startsWith('0 records returned'));
    const skip=page.getByRole('link',{name:'Skip to search',exact:true}),input=page.getByRole('searchbox',{name:'What are you investigating?'});
    const before=apiRequests.length,status=await page.locator('#archive-status').textContent();
    assert.ok((await skip.boundingBox()).y<0,'skip starts off-screen');
    await page.keyboard.press('Tab');
    assert.equal(await skip.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'first Tab reveals skip');
    const r=await skip.boundingBox();assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=width&&r.height>=44,'focused skip target fits');
    if(method==='Enter')await page.keyboard.press('Enter');else await skip.click();
    assert.equal(await input.evaluate(el=>el===document.activeElement),true,'native fragment focuses search');
    const url=new URL(page.url());assert.equal(url.hash,'#q');assert.equal(url.searchParams.get('q')||'',initial);
    assert.equal(await input.inputValue(),initial);assert.equal(await page.locator('#archive-status').textContent(),status);
    await page.keyboard.press('Tab');
    assert.equal(await page.getByRole('button',{name:'Search intelligence ↗'}).evaluate(el=>el===document.activeElement),true,'next Tab reaches submit');
    assert.equal(apiRequests.length,before,'skip does not start another search');assert.equal(documents,1,'skip does not reload');
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 12 native Chromium skip scenarios at 320/768/1280px verify first-Tab visibility/44px fit, Enter/pointer fragment focus on search, next Tab to submit, preserved initial query/status, no new search/reload/storage/errors/unexpected requests.');
  const waiting='Loading the public case archive… Your search will run when it is ready.';
  const failed='Archive unavailable. External research links remain accessible.';
  for(const oldPending of [true,false])for(const outcome of ['success','empty','failure'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();
    const errors=[],unexpected=[];let release,started,requests=0,documents=0;
    const gate=new Promise(resolve=>release=resolve),archiveStarted=new Promise(resolve=>started=resolve);
    const html=oldPending?original.replace("status.textContent=archiveFailed?'"+failed+"':'"+waiting+"'", "status.textContent='"+failed+"'"):original;
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html'){documents++;return route.fulfill({contentType:'text/html',body:html})}
      if(u.origin==='https://search.example'&&u.pathname==='/paper-trails.html')return route.fulfill({contentType:'text/html',body:'<h1>Isolated Paper Trails</h1>'});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co') {requests++;started();await gate;return route.fulfill({status:outcome==='failure'?500:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(outcome==='success'?records:[])})}
      if(u.hostname==='api.openalex.org'||u.hostname==='api.crossref.org')return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:u.hostname==='api.openalex.org'?'{"results":[]}':'{"message":{"items":[]}}'});
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html');await archiveStarted;
    const input=page.getByRole('searchbox',{name:'What are you investigating?'}),status=page.locator('#archive-status');
    await input.fill('Beta');await input.press('Enter');
    assert.equal(await status.textContent(),oldPending?failed:waiting,'pending request must not be called unavailable');
    assert.equal(await status.getAttribute('role'),'status');
    const r=await status.boundingBox();assert.ok(r.height>0&&r.x>=0&&r.x+r.width<=width,'status fits viewport');
    assert.equal(await input.evaluate(el=>el===document.activeElement),true);
    assert.equal(await page.locator('#results h3 a').count(),0);assert.equal(await page.locator('#results a').count(),0,'no recovery link while archive is pending');
    release();
    await page.waitForFunction(()=>/matching cases|Live case archive could not be loaded/.test(document.getElementById('archive-status').textContent));
    if(outcome==='failure') {
      assert.match(await status.textContent(),/^Live case archive could not be loaded/);
      assert.equal(await page.locator('#results').getByRole('link',{name:'Open Paper Trails',exact:true}).count(),1,'failure offers a real recovery link');
      await input.press('Enter');assert.equal(await status.textContent(),failed,'subsequent submission preserves true unavailable state');
      assert.equal(await page.locator('#results a').count(),1,'recovery survives resubmission');
      await page.getByRole('button',{name:'Clear search',exact:true}).press('Space');
      assert.equal(await page.locator('#results a').count(),1,'recovery survives clearing');
      await input.fill('Beta');await input.press('Enter');

    } else {
      assert.match(await status.textContent(),outcome==='empty'?/^0 matching cases among 0/:/^1 matching cases among 4/);
      assert.deepEqual(await page.locator('#results h3 a').allTextContents(),outcome==='empty'?[]:['Beta']);
    }
    assert.equal(await page.locator('#sources a').count(),9,'external discovery remains available');
    assert.equal(await input.inputValue(),'Beta');assert.equal(await input.evaluate(el=>el===document.activeElement),true);
    assert.equal(requests,1);assert.equal(documents,1);assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    if(outcome==='failure') {
      const recovery=page.locator('#results').getByRole('link',{name:'Open Paper Trails',exact:true});
      assert.equal(await recovery.getAttribute('href'),'./paper-trails.html');assert.equal(await recovery.getAttribute('target'),null);
      const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
      assert.equal(nodes.filter(n=>!n.ignored&&n.role?.value==='link'&&n.name?.value==='Open Paper Trails').length,1,'native named recovery link');
      const r=await recovery.boundingBox();assert.ok(r.height>=44&&r.x>=0&&r.x+r.width<=width,'recovery target fits at 44px');
      if(oldPending)await Promise.all([page.waitForURL('https://search.example/paper-trails.html'),recovery.click()]);
      else {
        for(let tab=0;tab<25;tab++){await page.keyboard.press('Tab');if(await recovery.evaluate(el=>el===document.activeElement))break;}
        assert.equal(await recovery.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
        await Promise.all([page.waitForURL('https://search.example/paper-trails.html'),page.keyboard.press('Enter')]);
      }
      assert.equal(await page.getByRole('heading',{name:'Isolated Paper Trails'}).count(),1);
    } else assert.equal(await page.locator('#results').getByRole('link',{name:'Open Paper Trails',exact:true}).count(),0,'successful/empty archives do not show failure recovery');
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 18 old/new Chromium scenarios distinguish pending archive search from successful, empty and failed responses at 320/768/1280px. Waiting/status fit, latest results, true failure on resubmit, nine external links, focus, one archive/document request and no storage/errors/unexpected requests verified. Six failure cases retain one named 44px recovery link after resubmit/Clear and reach exact same-tab isolated Paper Trails via pointer or native Tab/Enter; successful, empty and pending states have no recovery link.');
  const disclosure='Enter at least one non-space character. For archive matches, enter # followed by an exact Case ID. Search terms are limited to 300 characters. Submitting sends your search terms to OpenAlex and Crossref for scholarly discovery. Opening a URL containing a search query does too. Other external providers receive your terms when you open their links.';
  for(const initial of ['', 'Giza'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();
    const sent=[],errors=[],unexpected=[],rootSize=initial?16:32;
    const html=original.replace('<html lang="en">','<html lang="en" style="font-size:'+rootSize+'px">');
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:html});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co')return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'[]'});
      if(u.hostname==='api.openalex.org'||u.hostname==='api.crossref.org') {
        sent.push({host:u.hostname,term:u.searchParams.get(u.hostname==='api.openalex.org'?'search':'query')});
        return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:u.hostname==='api.openalex.org'?'{"results":[]}':'{"message":{"items":[]}}'});
      }
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
      unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html'+(initial?'?q='+initial:''));
    if(initial)await page.waitForFunction(()=>document.getElementById('live-status').textContent.startsWith('0 records returned'));
    const expected=term=>[{host:'api.openalex.org',term},{host:'api.crossref.org',term}];
    const sorted=items=>[...items].sort((a,b)=>a.host.localeCompare(b.host));
    assert.deepEqual(sorted(sent),initial?sorted(expected(initial)):[],'URL query starts scholarly requests; empty URL does not');
    const hint=page.locator('#search-disclosure');assert.equal(await hint.textContent(),disclosure);
    const box=await hint.boundingBox();assert.ok(box.height>0&&box.x>=0&&box.x+box.width<=width,'visible disclosure fits viewport');
    assert.equal(await hint.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
    const cdp=await context.newCDPSession(page),{nodes}=await cdp.send('Accessibility.getFullAXTree');
    const field=nodes.find(n=>!n.ignored&&n.role?.value==='searchbox');
    assert.equal(field.description?.value,disclosure,'native field description explains query destinations');
    const landmarks=nodes.filter(n=>!n.ignored&&n.role?.value==='search');
    assert.equal(landmarks.length,1,'exactly one search landmark');
    assert.equal(landmarks[0].name?.value,'Evidence Atlas','search landmark has a concise product name');
    const byId=new Map(nodes.map(n=>[n.nodeId,n])),descendants=[];
    const collect=n=>{for(const id of n.childIds||[]){const child=byId.get(id);if(child){descendants.push(child);collect(child);}}};collect(landmarks[0]);
    assert.ok(descendants.some(n=>n.nodeId===field.nodeId),'labelled searchbox belongs to search landmark');
    for(const name of ['Search intelligence ↗','Clear search'])assert.ok(descendants.some(n=>!n.ignored&&n.role?.value==='button'&&n.name?.value===name),'search action is inside landmark: '+name);
    assert.ok(descendants.some(n=>!n.ignored&&n.name?.value===disclosure),'query-sharing disclosure is inside search landmark');
    assert.equal(await page.getByRole('search',{name:'Evidence Atlas',exact:true}).getByRole('searchbox',{name:'What are you investigating?'}).count(),1);

    const input=page.getByRole('searchbox',{name:'What are you investigating?'}),before=sent.length;
    const inputBox=await input.boundingBox();assert.ok(inputBox.x>=0&&inputBox.x+inputBox.width<=width,'search input fits with default or enlarged root text');
    assert.equal(await input.evaluate(el=>getComputedStyle(el).fontSize),rootSize+'px','input respects enlarged root text');
    assert.equal(await page.locator('meta[name=viewport]').getAttribute('content'),'width=device-width,initial-scale=1','viewport zoom policy unchanged');
    await input.fill('Beta');await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(sent.length,before,'typing alone does not send a scholarly query');
    const responses=['api.openalex.org','api.crossref.org'].map(host=>page.waitForResponse(r=>new URL(r.url()).hostname===host));
    await input.press('Enter');await Promise.all(responses);
    assert.deepEqual(sorted(sent.slice(before)),sorted(expected('Beta')),'Enter sends exact submitted terms to both named providers');
    assert.equal(await input.evaluate(el=>el===document.activeElement),true);
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: query disclosure fits 320/768/1280px and is the native searchbox description. Six isolated scenarios verify one named native search landmark containing the labelled searchbox, both actions and disclosure; initial URL query and Enter send exact terms to OpenAlex/Crossref, empty URL and typing alone do not; default16px/enlarged32px root-text cases retain input fit, Enter behavior, focus and zoom policy, with no storage/errors/unexpected requests.');
  for(const oldQuery of [true,false])for(const initial of ['', 'Giza'])for(const changed of [false,true])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();
    const errors=[],unexpected=[];let archiveRequests=0,release,started;
    const archiveStarted=new Promise(resolve=>started=resolve),archiveGate=new Promise(resolve=>release=resolve);
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:oldQuery?original.replace('loaded=true;render(submittedTerm)','loaded=true;render(initial)'):original});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'&&u.pathname==='/functions/v1/evidence-atlas/api/cases') {
        archiveRequests++;started();await archiveGate;
        return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(records)});
      }
      if(u.hostname==='api.openalex.org')return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"results":[]}'});
      if(u.hostname==='api.crossref.org')return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"message":{"items":[]}}'});
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
      unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://search.example/global-search.html'+(initial?'?q='+initial:''));await archiveStarted;
    const input=page.getByRole('searchbox',{name:'What are you investigating?'});
    if(changed)for(const term of ['Alpha','Beta']) {await input.fill(term);await input.press('Enter');}
    await input.fill('Gamma'); // Typing alone must not become a submitted search.
    release();await page.waitForFunction(()=>document.getElementById('archive-status').textContent.includes('published case'));
    const expected=changed&&!oldQuery?'Beta':initial;
    assert.deepEqual(await page.locator('#results h3 a').allTextContents(),expected?[expected]:[],'archive arrival uses last submitted term, not later typing');
    const submitted=changed?'Beta':initial;
    if(!oldQuery) {
      const label=submitted?'Submitted search: '+submitted:'No search submitted.';
      assert.equal(await page.locator('#search-context').textContent(),label,'context follows submitted term while field contains unsubmitted Gamma');
      const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
      for(const name of ['Published case matches','Research results from the open web']) {
        const region=nodes.find(n=>!n.ignored&&n.role?.value==='region'&&n.name?.value===name);
        assert.equal(region?.description?.value,label,'native result region describes submitted query');
      }
      assert.equal(await page.locator('#search-context').getAttribute('aria-live'),null,'context does not add another live region');
    }

    assert.equal(new URL(page.url()).searchParams.get('q')||'',submitted);
    assert.equal(await input.inputValue(),'Gamma','archive completion preserves unfinished input');
    assert.equal(await input.evaluate(el=>el===document.activeElement),true,'archive completion does not steal focus');
    const scholar=new URL(await page.locator('#sources a').first().getAttribute('href'));
    assert.equal(scholar.searchParams.get('q'),submitted||'public records');
    assert.equal(archiveRequests,1);
    await input.press('Enter');
    assert.deepEqual(await page.locator('#results h3 a').allTextContents(),['Gamma'],'search after load remains functional');
    assert.equal(new URL(page.url()).searchParams.get('q'),'Gamma');
    if(!oldQuery){assert.equal(await page.locator('#search-context').textContent(),'Submitted search: Gamma');await page.getByRole('button',{name:'Clear search',exact:true}).press('Space');assert.equal(await page.locator('#search-context').textContent(),'No search submitted.');}
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 24 native Chromium scenarios reproduce stale initial-query archive results and verify latest submitted query recovery at 320/768/1280px, with/without initial URL query and intervening submissions. Unsubmitted typing, focus, URL/provider query, single archive request and post-load Enter search remain correct; no errors/storage/unexpected requests. Fixed cases expose submitted query context visibly and in both native result-region descriptions while unsubmitted edits remain distinct; Enter/Clear update context without another live region.');
} finally {await browser.close()}
