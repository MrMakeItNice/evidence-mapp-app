import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.SEARCH_PLAYWRIGHT_MODULE?pathToFileURL(process.env.SEARCH_PLAYWRIGHT_MODULE).href:'playwright');
const original=await readFile(new URL('../global-search.html',import.meta.url),'utf8');
const records=['Giza','Alpha','Beta','Gamma'].map((title,i)=>({id:String(i+1),title,summary:title+' archive record'}));
const browser=await chromium.launch();
try {
  const disclosure='Submitting sends your search terms to OpenAlex and Crossref for scholarly discovery. Opening a URL containing a search query does too. Other external providers receive your terms when you open their links.';
  for(const initial of ['', 'Giza'])for(const width of [320,768,1280]) {
    const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();
    const sent=[],errors=[],unexpected=[];
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin==='https://search.example'&&u.pathname==='/global-search.html')return route.fulfill({contentType:'text/html',body:original});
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
    const input=page.getByRole('searchbox',{name:'What are you investigating?'}),before=sent.length;
    await input.fill('Beta');await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(sent.length,before,'typing alone does not send a scholarly query');
    const responses=['api.openalex.org','api.crossref.org'].map(host=>page.waitForResponse(r=>new URL(r.url()).hostname===host));
    await input.press('Enter');await Promise.all(responses);
    assert.deepEqual(sorted(sent.slice(before)),sorted(expected('Beta')),'Enter sends exact submitted terms to both named providers');
    assert.equal(await input.evaluate(el=>el===document.activeElement),true);
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: query disclosure fits 320/768/1280px and is the native searchbox description. Six isolated scenarios verify initial URL query and Enter send exact terms to OpenAlex/Crossref, empty URL and typing alone do not; focus retained, no storage/errors/unexpected requests.');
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
    assert.equal(new URL(page.url()).searchParams.get('q')||'',submitted);
    assert.equal(await input.inputValue(),'Gamma','archive completion preserves unfinished input');
    assert.equal(await input.evaluate(el=>el===document.activeElement),true,'archive completion does not steal focus');
    const scholar=new URL(await page.locator('#sources a').first().getAttribute('href'));
    assert.equal(scholar.searchParams.get('q'),submitted||'public records');
    assert.equal(archiveRequests,1);
    await input.press('Enter');
    assert.deepEqual(await page.locator('#results h3 a').allTextContents(),['Gamma'],'search after load remains functional');
    assert.equal(new URL(page.url()).searchParams.get('q'),'Gamma');
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await context.close();
  }
  console.log('PASS: 24 native Chromium scenarios reproduce stale initial-query archive results and verify latest submitted query recovery at 320/768/1280px, with/without initial URL query and intervening submissions. Unsubmitted typing, focus, URL/provider query, single archive request and post-load Enter search remain correct; no errors/storage/unexpected requests.');
} finally {await browser.close()}
