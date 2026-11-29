import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.SEARCH_PLAYWRIGHT_MODULE?pathToFileURL(process.env.SEARCH_PLAYWRIGHT_MODULE).href:'playwright');
const original=await readFile(new URL('../global-search.html',import.meta.url),'utf8');
const records=['Giza','Alpha','Beta','Gamma'].map((title,i)=>({id:String(i+1),title,summary:title+' archive record'}));
const browser=await chromium.launch();
try {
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
