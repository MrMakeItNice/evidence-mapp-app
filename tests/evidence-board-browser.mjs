import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createServer } from 'node:http';
import { once } from 'node:events';

// CI installs this pinned test-only dependency outside the repository.
const { chromium } = await import(process.env.EVIDENCE_BOARD_PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.EVIDENCE_BOARD_PLAYWRIGHT_MODULE).href : 'playwright');
const html = await readFile(new URL('../evidence-board.html', import.meta.url), 'utf8');
const paperTrailsHtml = await readFile(new URL('../paper-trails.html', import.meta.url), 'utf8');
const cases = [{ id: '1', title: 'Investigation ' + 'UnbrokenTitle'.repeat(25) }];
const references = [
  { case_id: '1', title: 'Browser fixture citation', url: 'https://records.example/document?id=42#page=2', publisher: 'Fixture archive', publication_date: '1977-08-03', reference_code: 'S1', source_id: 204, source_role: 'Annotated research reference' },
  { case_id: '1', title: 'Second page citation', url: 'https://records.example/document?id=42#page=3' },
  { case_id: '1', title: 'Duplicate destination', url: 'https://RECORDS.example:443/document?id=42#page=2' },
  { case_id: '1', title: 'Credential-bearing fixture', url: 'https://records.example@untrusted.example/document' },
  { case_id: '1', title: 'Unsafe scheme fixture', url: 'javascript:alert(1)' },
  { case_id: '2', title: 'Different case citation', url: 'https://records.example/other' },
];
let archiveServer;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(10000);
  const errors = [], unexpected = [];
  let caseBatch=cases, rejectCaseRequest = false, failedCaseRequests = 0;
  page.on('pageerror', error => errors.push(error.message));
  const fixtureRoute=async route => {
    const url = new URL(route.request().url());
    if (url.origin === 'https://board.example' && url.pathname === '/evidence-board.html')
      return route.fulfill({ contentType: 'text/html', body: html });
    if(url.origin==='https://board.example'&&url.pathname==='/index.html')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Homepage destination fixture</title><h1>Homepage destination fixture</h1>'});
    if(url.origin==='https://board.example'&&url.pathname==='/paper-trails.html')return route.fulfill({contentType:'text/html',body:paperTrailsHtml});
    if(url.hostname==='fonts.googleapis.com')return route.fulfill({contentType:'text/css',body:''});
    if (url.origin === 'https://board.example' && url.pathname === '/connection-explorer.html')
      return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Connection explorer fixture</title><h1>Connection explorer fixture</h1>'});
    if (url.origin === 'https://board.example' && url.pathname === '/paper-trails-data.json')
      return route.fulfill({ json: { references } });
    if (url.hostname === 'nxlffnplqdobfqxogmxo.supabase.co' && url.pathname === '/functions/v1/evidence-atlas/api/cases') {
      if (rejectCaseRequest) {
        failedCaseRequests++;
        return route.fulfill({ status: 503, json: { error: 'Fixture service unavailable' }, headers: { 'access-control-allow-origin': '*' } });
      }
      return route.fulfill({ json: caseBatch, headers: { 'access-control-allow-origin': '*' } });
    }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204 });
    unexpected.push(route.request().url());
    return route.abort();
  };
  for(const mobile of [false,true])for(const javaScriptEnabled of [true,false]){
    const context=await browser.newContext({viewport:mobile?{width:320,height:700}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile,javaScriptEnabled});
    const skipPage=await context.newPage();skipPage.on('pageerror',e=>errors.push(e.message));await skipPage.route('**/*',fixtureRoute);
    await skipPage.goto('https://board.example/paper-trails.html');
    if(javaScriptEnabled)await skipPage.locator('#summary').filter({hasText:'case files'}).waitFor();
    const skip=skipPage.getByRole('link',{name:'Skip to case search',exact:true});
    assert.equal(await skip.evaluate(el=>el.getBoundingClientRect().bottom<0),true,'shortcut is offscreen until focused');
    await skipPage.keyboard.press('Tab');
    assert.equal(await skip.evaluate(el=>el===document.activeElement),true,'first Tab reaches shortcut');
    assert.ok(await skip.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&r.height>=44;}));
    await skipPage.keyboard.press('Enter');
    await skipPage.waitForURL('**/paper-trails.html#archive-search-title');
    await skipPage.waitForFunction(()=>document.activeElement===document.getElementById('archive-search-title'));
    assert.equal(await skipPage.locator('#archive-search-title').evaluate(el=>el===document.activeElement),true,'native anchor transfers focus to archive heading');
    assert.ok(await skipPage.locator('#archive-search-title').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}));
    await skipPage.keyboard.press('Tab');
    if(!javaScriptEnabled){
      const fallback=skipPage.getByRole('link',{name:'Browse financial trails and original records'});
      assert.equal(await fallback.evaluate(el=>el===document.activeElement),true);
      assert.equal(await skipPage.getByRole('searchbox').count(),0);
      assert.equal(await skipPage.locator('#summary').isVisible(),false);
      assert.equal(await skipPage.locator('#caseList').isVisible(),false);
      if(mobile)await fallback.tap();else await fallback.press('Enter');
      await skipPage.waitForURL('**/paper-trails.html#financial-trails');
      assert.equal(await skipPage.getByRole('heading',{name:'Financial trails',exact:true}).isVisible(),true);
      assert.ok(await skipPage.locator('#financial-trails a[href^="https://"]').count()>0);
      console.log('PASS: '+(mobile?'320px tap':'Desktop Enter')+' reaches original financial records with scripting disabled.');
    }else{
      await skipPage.waitForFunction(()=>document.activeElement===document.getElementById('search'));
      assert.equal(await skipPage.getByRole('heading',{name:'Case not found',exact:true}).count(),0,'archive shortcut must not enter case routing');
      assert.equal(await skipPage.locator('#detail h2').textContent(),'Choose an investigation','shortcut preserves the initial reader');
      assert.equal(await skipPage.getByRole('region',{name:'Choose an investigation',exact:true}).count(),1);
      assert.equal(await skipPage.locator('#search').evaluate(el=>el===document.activeElement),true,'next Tab continues to search rather than header links');
      assert.equal(await skipPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      console.log('PASS: '+(mobile?'320px mobile viewport':'Desktop')+' first-Tab search skip reveals a 44px link, focuses visible archive heading and continues to search with JavaScript enabled.');
      const archiveRegion=skipPage.getByRole('search',{name:'Case archive',exact:true});
      assert.equal(await archiveRegion.count(),1,'native archive search is discoverable as a named landmark');
      const archiveInput=archiveRegion.getByRole('searchbox',{name:'Search cases',exact:true});
      assert.equal(await archiveInput.count(),1);assert.equal(await archiveRegion.getByRole('combobox',{name:'Filter topic',exact:true}).count(),1);
      const archiveUrl=skipPage.url(), readerBeforeSearch=await skipPage.locator('#detail').innerHTML();
      await archiveInput.fill('no-match-landmark-fixture');
      assert.equal(await skipPage.locator('#resultCount').textContent(),'0 matches');
      assert.equal(await archiveInput.evaluate(el=>el===document.activeElement),true);
      await archiveInput.press('Enter');assert.equal(skipPage.url(),archiveUrl,'search region does not introduce form submission/navigation');
      assert.equal(await skipPage.locator('#detail').innerHTML(),readerBeforeSearch,'search retains the reader');
      await archiveInput.fill('');
      assert.equal(await skipPage.locator('#caseList [data-case]').count(),cases.length);
      assert.equal(await archiveInput.evaluate(el=>el===document.activeElement),true);
      console.log('PASS: '+(mobile?'320px':'Desktop')+' native Case archive search landmark exposes named search/topic controls, preserves focus/reader/URL on Enter with JavaScript enabled (filter and clear verified).');
      const longCase=skipPage.locator('#caseList [data-case="1"]'), longTitle=longCase.locator('strong');
      assert.equal(await longTitle.textContent(),cases[0].title);
      assert.ok(await longTitle.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'full unbroken title fits inside case card');
      if(mobile)await longCase.tap();else await longCase.press('Enter');
      const readerTitle=skipPage.locator('#detail h2');
      assert.equal(await readerTitle.textContent(),cases[0].title);
      assert.equal(await skipPage.getByRole('region',{name:cases[0].title,exact:true}).evaluate(el=>el===document.activeElement),true);
      assert.ok(await readerTitle.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'full unbroken title fits inside reader');
      assert.equal(await skipPage.locator('#detail .source a').first().getAttribute('href'),references[0].url);
      assert.equal(await skipPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      await skipPage.keyboard.press('Escape');
      assert.equal(await longCase.evaluate(el=>el===document.activeElement),true);
      assert.equal(await skipPage.locator('#caseList [aria-pressed="true"]').count(),1);
      assert.equal(skipPage.url(),'https://board.example/paper-trails.html#case-1');
      console.log('PASS: '+(mobile?'320px tap':'Desktop Enter')+' full unbroken case title wraps within both list card and reader, preserves exact source/route/selection and Escape return focus.');
    }
    if(javaScriptEnabled){
      const originalBatch=caseBatch;
      try{
        for(const [title,direction] of [['(2026) تحقيق تجريبي C++','rtl'],['(2026) Investigation العربية','ltr']]){
          caseBatch=[{...cases[0],title}];
          await skipPage.goto('https://board.example/paper-trails.html');
          const titleCard=skipPage.locator('#caseList [data-case="1"]'),cardTitle=titleCard.locator('strong');
          await cardTitle.waitFor();
          assert.equal(await cardTitle.textContent(),title);
          assert.equal(await cardTitle.evaluate(el=>getComputedStyle(el).direction),direction);
          if(mobile)await titleCard.tap();else await titleCard.press('Enter');
          const heading=skipPage.locator('#detail h2');
          assert.equal(await heading.textContent(),title);
          assert.equal(await heading.evaluate(el=>getComputedStyle(el).direction),direction);
          assert.equal(await skipPage.locator('#detail .meta').evaluate(el=>getComputedStyle(el).direction),'ltr','case metadata retains interface direction');
          assert.equal(await skipPage.locator('#detail .source a').first().getAttribute('href'),references[0].url);
          assert.equal(skipPage.url(),'https://board.example/paper-trails.html#case-1');
          assert.equal(await skipPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
          await skipPage.keyboard.press('Escape');
          assert.equal(await titleCard.evaluate(el=>el===document.activeElement),true);
        }
      }finally{caseBatch=originalBatch;}
      console.log('PASS: '+(mobile?'320px tap':'Desktop Enter')+' mixed-direction case titles use first-strong direction in list and reader, preserve exact text/source/route, English metadata and Escape return focus.');
    }
    if(javaScriptEnabled){
      const originalBatch=caseBatch,originalSourceTitle=references[0].title;
      const connectedTitle='Connected '+ 'UnbrokenCase'.repeat(25),sharedTitle='Shared '+ 'UnbrokenRecord'.repeat(25);
      caseBatch=[cases[0],{id:'2',title:connectedTitle}];
      references[0].title=sharedTitle;
      references.push({case_id:'2',source_id:204,title:sharedTitle,url:references[0].url});
      try{
        await skipPage.goto('about:blank'); // Reload the archive after changing fixture records.
        await skipPage.goto('https://board.example/paper-trails.html#case-1');
        const related=skipPage.locator('#connectionMap [data-related="2"]');
        await related.waitFor();
        assert.equal(await related.locator('strong').textContent(),connectedTitle);
        assert.equal(await related.locator('small').textContent(),'Shared record: '+sharedTitle);
        for(const part of ['strong','small'])assert.ok(await related.locator(part).evaluate(el=>el.scrollWidth<=el.clientWidth+1),'related '+part+' wraps without internal overflow');
        assert.ok(await related.evaluate(el=>{const r=el.getBoundingClientRect(),p=document.getElementById('detail').getBoundingClientRect();return r.left>=p.left&&r.right<=p.right&&r.height>=44;}),'related navigation stays inside reader with a touch target');
        assert.equal(await skipPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
        if(mobile)await related.tap();else await related.press('Enter');
        assert.equal(await skipPage.locator('#detail h2').textContent(),connectedTitle);
        assert.equal(skipPage.url(),'https://board.example/paper-trails.html#case-2');
        assert.equal(await skipPage.locator('#detail .source a').last().getAttribute('href'),references[0].url);
        await skipPage.keyboard.press('Escape');
        assert.equal(await skipPage.locator('#caseList [data-case="2"]').evaluate(el=>el===document.activeElement),true);
        console.log('PASS: '+(mobile?'320px tap':'Desktop Enter')+' related-case long title and shared-record label wrap inside the reader, preserve exact text/source and navigate to the correct case with Escape return focus.');
      }finally{caseBatch=originalBatch;references[0].title=originalSourceTitle;references.pop();}
    }
    const financialCase=skipPage.getByRole('link',{name:'Open the related Epstein case file'});
    assert.equal(await financialCase.count(),0,'a case outside the loaded archive has no active link');
    assert.ok(await skipPage.locator('#money-epstein a[href^="https://"]').isVisible());
    if(javaScriptEnabled){
      const originalBatch=caseBatch;
      try{
        caseBatch=[{id:100,title:'Financial case fixture'}];
        await skipPage.goto('about:blank');
        await skipPage.goto('https://board.example/paper-trails.html');
        await financialCase.waitFor();
        if(mobile)await financialCase.tap();else await financialCase.press('Enter');
        await skipPage.waitForURL('**/paper-trails.html#case-100');
        const reader=skipPage.getByRole('region',{name:'Financial case fixture',exact:true});
        await reader.waitFor();
        assert.equal(await reader.evaluate(el=>el===document.activeElement),true);
        console.log('PASS: '+(mobile?'320px tap':'Desktop Enter')+' opens the published financial case and focuses its reader.');
      }finally{caseBatch=originalBatch;}
    }
    // Header anchors keep native navigation and generous hit areas, including without scripts.
    await skipPage.goto('about:blank');await skipPage.goto('https://board.example/paper-trails.html');
    const nav=skipPage.getByRole('navigation',{name:'Main navigation',exact:true});
    const navLinks=nav.getByRole('link');assert.equal(await navLinks.count(),5);
    for(const link of await navLinks.all())assert.ok(await link.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.width>=44&&r.left>=0&&r.right<=innerWidth;}),'header links fit and meet 44px targets');
    const financial=nav.getByRole('link',{name:'Financial trails',exact:true});
    const library=nav.getByRole('link',{name:'Case library',exact:true});
    if(mobile)await financial.tap();else{
      for(let i=0;i<4;i++)await skipPage.keyboard.press('Tab');
      assert.equal(await financial.evaluate(el=>el===document.activeElement),true,'normal Tab sequence reaches financial link');
      assert.equal(await financial.evaluate(el=>{const s=getComputedStyle(el);return s.outlineStyle==='solid'&&parseFloat(s.outlineWidth)>=3;}),true);
      await skipPage.keyboard.press('Enter');
    }
    await skipPage.waitForURL('**/paper-trails.html#financial-trails');
    assert.ok(await skipPage.locator('#moneyTitle').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}));
    const recordLinks = skipPage.locator('#financial-trails a[target="_blank"]');
    const tabHint = skipPage.getByText('Original records open in a new tab.', { exact: true });
    assert.ok(await tabHint.isVisible());
    assert.equal(await recordLinks.count(), 4);
    for (const link of await recordLinks.all()) {
      assert.equal(await link.getAttribute('aria-describedby'), await tabHint.getAttribute('id'));
    }
    assert.equal(await skipPage.locator('#financial-case-link').getAttribute('aria-describedby'), null);
    const source = skipPage.getByRole('link', { name: 'Read the World Health Organization record', exact: true });
    const sourceUrl = await source.getAttribute('href');
    await context.route(sourceUrl, route => route.fulfill({ contentType: 'text/html', body: '<title>Original record fixture</title>' }));
    const [recordTab] = await Promise.all([
      skipPage.waitForEvent('popup'),
      mobile ? source.tap() : source.press('Enter'),
    ]);
    await recordTab.waitForURL(sourceUrl);
    assert.equal(await recordTab.title(), 'Original record fixture');
    await recordTab.close();
    assert.equal(skipPage.url(), 'https://board.example/paper-trails.html#financial-trails');
    console.log('PASS: Financial source new-tab notice and native opening via ' + (mobile ? '320px tap' : 'desktop Enter') + ', JavaScript ' + (javaScriptEnabled ? 'on' : 'off') + '.');
    if(mobile)await library.tap();else await library.press('Enter');
    await skipPage.waitForURL('**/paper-trails.html#explore');
    assert.ok(await skipPage.locator('#archive-search-title').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}));
    assert.equal(await skipPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    console.log('PASS: '+(mobile?'320px touch':'Desktop native Tab/Enter')+' Paper Trails header links meet 44px targets and navigate to visible financial/archive sections with JavaScript '+(javaScriptEnabled?'enabled':'disabled')+'.');
    for(const selector of ['.brand','nav a[href="./index.html"]']){
      await skipPage.goto('about:blank');await skipPage.goto('https://board.example/paper-trails.html');
      const homeLink=skipPage.locator(selector);
      assert.equal(await homeLink.getAttribute('href'),'./index.html','Home and brand point directly to the main homepage');
      assert.ok(await homeLink.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth&&r.top>=0;}),'Home and brand have visible 44px targets within the viewport');
      if(selector==='.brand')assert.equal(await homeLink.evaluate(el=>getComputedStyle(el).fontSize),'17px','target enlargement preserves logo typography');
      if(mobile)await homeLink.tap();else await homeLink.press('Enter');
      await skipPage.waitForURL('https://board.example/index.html');
      await skipPage.getByRole('heading',{name:'Homepage destination fixture',exact:true}).waitFor();
      assert.equal(skipPage.url(),'https://board.example/index.html','navigation does not pass through the discover page');
    }
    console.log('PASS: '+(mobile?'320px tap':'Desktop Enter')+' Paper Trails Home and brand links have 44px targets and navigate directly to index.html with JavaScript '+(javaScriptEnabled?'enabled':'disabled')+'.');
    await context.close();
  }
  await page.route('**/*',fixtureRoute);
  await page.goto('https://board.example/evidence-board.html#case=1');
  await page.waitForFunction(() => !document.getElementById('save').disabled);
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('.skip-board').first().evaluate(el => el === document.activeElement), true);
  await page.keyboard.press('Tab');
  assert.equal(await page.getByRole('link', { name: 'Skip to case search', exact: true }).evaluate(el => el === document.activeElement), true);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement.id === 'case-files-heading');
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => document.activeElement.id === 'search');
  console.log('PASS: second skip link reaches the case-search heading and native Tab enters the search input.');

  const caseSearch = page.getByRole('search', { name: 'Published cases', exact: true });
  assert.equal(await caseSearch.count(), 1, 'case search exposes a named landmark');
  const searchbox = caseSearch.getByRole('searchbox', { name: 'Search published cases', exact: true });
  assert.equal(await searchbox.count(), 1);
  assert.equal(await caseSearch.locator('#case-search-status').count(), 1);
  const searchUrl = page.url();
  const initialCards = await page.locator('.tile').allTextContents();
  await searchbox.fill('No matching investigation');
  assert.equal(await caseSearch.locator('#cases button').count(), 0);
  await searchbox.press('Enter');
  assert.equal(page.url(), searchUrl, 'Enter must not submit or navigate away');
  assert.deepEqual(await page.locator('.tile').allTextContents(), initialCards, 'filtering preserves the open board');
  await caseSearch.getByRole('button', { name: 'Clear search', exact: true }).click();
  assert.equal(await searchbox.inputValue(), '');
  assert.equal(await searchbox.evaluate(el => el === document.activeElement), true);
  assert.equal(await caseSearch.locator('#cases button').count(), cases.length);
  assert.deepEqual(await page.locator('.tile').allTextContents(), initialCards);
  console.log('PASS: named case-search landmark contains controls, status and results; filtering, Enter and Clear preserve the open board.');

  await page.goto('about:blank'); // Force a new document, rather than same-page fragment navigation.
  await page.goto('https://board.example/evidence-board.html#case=1');
  await page.waitForFunction(() => !document.getElementById('save').disabled);
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('.skip-board').first().evaluate(el => el === document.activeElement), true);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement.id === 'board-controls');
  const citation = page.locator('.tile').nth(1);
  await citation.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement === document.querySelector('#details h2'));
  await page.keyboard.press('Escape');
  assert.equal(await citation.evaluate(el => el === document.activeElement), true);
  console.log('PASS: native skip-link focus, keyboard source inspection and Escape return.');

  await page.emulateMedia({ forcedColors: 'active' });
  const selection = await citation.evaluate(el => {
    const style = getComputedStyle(el);
    return { forced: matchMedia('(forced-colors: active)').matches, border: style.borderTopStyle,
      width: style.borderTopWidth, shadow: style.boxShadow, outline: style.outlineStyle, offset: style.outlineOffset };
  });
  assert.deepEqual(selection, { forced: true, border: 'double', width: '3px', shadow: 'none', outline: 'solid', offset: '3px' });
  assert.equal(await page.locator('#cases button[aria-pressed="true"]').evaluate(el => getComputedStyle(el).borderTopStyle), 'double');
  await page.emulateMedia({ forcedColors: 'none' });
  assert.equal(await citation.evaluate(el => getComputedStyle(el).borderTopStyle), 'solid');
  console.log('PASS: forced-colors selection borders and separate focus outline; normal border restored.');

  // Returning from the inspector must reveal the selected card without moving evidence.
  for (const [width, height] of [[1280,800], [320,700]]) {
    await page.setViewportSize({ width, height });
    await page.locator('#reset').click();
    const position = await citation.evaluate(el => [el.style.left, el.style.top]);
    const saved = await page.evaluate(() => localStorage.getItem('atlas-evidence-board-layout-v2-1'));
    const zoom = await page.locator('#zoom-level').textContent();
    const board = page.locator('#viewport');
    await board.focus();
    for (let i = 0; i < 16; i++) await page.keyboard.press('Shift+ArrowRight');
    assert.ok(await citation.evaluate(el => el.getBoundingClientRect().left > document.getElementById('viewport').getBoundingClientRect().right),
      'fixture card must be outside the board before locating');
    const locate = page.getByRole('button', { name: 'Find selected card on board' });
    if (width === 320) assert.ok(await locate.evaluate(el => el.getBoundingClientRect().height >= 44), 'locate touch target');
    await locate.click();
    assert.ok(await citation.evaluate(el => {
      const card = el.getBoundingClientRect(), frame = document.getElementById('viewport').getBoundingClientRect();
      return document.activeElement === el && card.left >= frame.left - 1 && card.right <= frame.right + 1 &&
        card.top >= frame.top - 1 && card.bottom <= frame.bottom + 1 &&
        card.bottom > 0 && card.top < innerHeight;
    }), 'locate must reveal and focus the citation in the visible board');
    assert.deepEqual(await citation.evaluate(el => [el.style.left, el.style.top]), position);
    assert.equal(await citation.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#details h2').textContent(), references[0].title);
    assert.equal(await page.locator('#zoom-level').textContent(), zoom);
    assert.equal(await page.evaluate(() => localStorage.getItem('atlas-evidence-board-layout-v2-1')), saved);
  }
  console.log('PASS: locate selected citation at desktop and phone widths without altering card coordinates, zoom, or saved layout.');

  // Verify the actual rendered provenance controls, not only the URL helper.
  assert.equal(await page.locator('.tile').count(), 3, 'case plus exactly two eligible distinct citations');
  assert.match(await page.locator('#citation-count').textContent(), /Showing 2 of 2 unique indexed citation URLs/);
  for (let i = 0; i < 2; i++) {
    const card = page.locator('.tile').nth(i + 1), record = references[i];
    await card.focus();
    await page.keyboard.press('Enter');
    const inspector = page.locator('#details'), link = inspector.locator('a');
    assert.equal(await inspector.locator('h2').textContent(), record.title);
    assert.match(await inspector.locator('.badge').textContent(), /not independently verified/);
    assert.equal(await inspector.locator('.indexed-url').textContent(), 'Indexed URL: ' + record.url);
    const trace = inspector.locator('.source-trace');
    assert.equal(await trace.count(), 1);
    assert.deepEqual((await trace.textContent()).split('\n'), [
      'Publisher: ' + (record.publisher || 'Not recorded'),
      'Publication date: ' + (record.publication_date || 'Not recorded'),
      'Reference: ' + (record.reference_code || 'Not recorded'),
      'Source host: records.example',
      'Atlas source record ID: ' + (record.source_id || 'Not recorded'),
      'Indexed association (not a verified relationship): ' + (record.source_role || 'Not recorded')
    ]);
    assert.equal(await trace.evaluate(el => getComputedStyle(el).whiteSpace), 'pre-line');
    assert.ok(await trace.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth + 1 && el.scrollWidth <= el.clientWidth + 1;
    }), 'source trace must fit the narrow inspector');
    assert.equal(await link.count(), 1);
    assert.equal(await link.evaluate(el => el.href), record.url);
    assert.equal(await link.getAttribute('target'), '_blank');
    assert.ok((await link.getAttribute('rel')).split(/\s+/).includes('noopener'));
    assert.ok((await link.getAttribute('rel')).split(/\s+/).includes('noreferrer'));
    await page.keyboard.press('Escape');
    assert.equal(await card.evaluate(el => el === document.activeElement), true);
  }
  console.log('PASS: native source inspector preserves distinct page URLs and rejects duplicate, credential-bearing, unsafe and unrelated citation fixtures.');

  // Warn before the alternate pointer path opens a separate browsing context.
  assert.match(await page.locator('#card-instructions').innerText(), /Double-click a citation to open its indexed URL in a new tab/);
  const warningIds = (await citation.getAttribute('aria-describedby')).split(/\s+/);
  assert.ok(warningIds.includes('card-instructions'));
  const boardUrlBeforePopup = page.url();
  await page.context().route('https://records.example/**', route => route.fulfill({ contentType: 'text/html', body: '<title>Fixture indexed document</title>' }));
  await page.getByRole('button', { name: 'Fit all cards', exact: true }).click();
  const popupOpened = page.waitForEvent('popup');
  await citation.dblclick();
  const sourcePopup = await popupOpened;
  await sourcePopup.waitForLoadState('domcontentloaded');
  assert.equal(sourcePopup.url(), references[0].url);
  assert.equal(page.url(), boardUrlBeforePopup);
  await sourcePopup.close();
  assert.equal(await citation.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#details h2').textContent(), references[0].title);
  console.log('PASS: persistent card guidance warns of a new tab; double-click opens the exact indexed fixture URL and retains the board.');



  // Narrow the pane while native keyboard focus remains on the citation.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator('#reset').click();
  await page.keyboard.press('Tab');
  await citation.focus();
  const beforeResize = await citation.evaluate(el => ({ left: el.style.left, top: el.style.top,
    selected: el.getAttribute('aria-pressed'), zoom: document.getElementById('zoom-level').textContent }));
  await page.setViewportSize({ width: 320, height: 700 });
  await page.waitForFunction(() => {
    const card = document.activeElement, frame = document.getElementById('viewport');
    if (!card.matches('.tile:focus-visible')) return false;
    const bounds = card.getBoundingClientRect(), viewport = frame.getBoundingClientRect();
    return bounds.left >= viewport.left - 1 && bounds.right <= viewport.right + 1;
  });
  assert.deepEqual(await citation.evaluate(el => ({ left: el.style.left, top: el.style.top,
    selected: el.getAttribute('aria-pressed'), zoom: document.getElementById('zoom-level').textContent })), beforeResize);
  console.log('PASS: keyboard-focused citation stays visible after narrowing without changing its layout, selection or zoom.');

  for (const [width, height] of [[320,700], [1280,800]]) {
    await page.setViewportSize({ width, height });
    const positions = await page.locator('.tile').evaluateAll(cards => cards.map(card => [card.style.left, card.style.top, card.getAttribute('aria-pressed')]));
    const inspectorTitle = await page.locator('#details h2').textContent();
    const savedLayout = await page.evaluate(() => localStorage.getItem('atlas-evidence-board-layout-v2-1'));
    await page.getByRole('button', { name: 'Fit all cards', exact: true }).click();
    assert.ok(await page.locator('.tile').evaluateAll(cards => {
      const frame = document.getElementById('viewport').getBoundingClientRect();
      return cards.every(card => { const box = card.getBoundingClientRect(); return box.left >= frame.left + 15 && box.right <= frame.right - 15 && box.top >= frame.top + 15 && box.bottom <= frame.bottom - 15; });
    }), 'every card must fit inside the board with a visible margin');
    assert.deepEqual(await page.locator('.tile').evaluateAll(cards => cards.map(card => [card.style.left, card.style.top, card.getAttribute('aria-pressed')])), positions);
    assert.equal(await page.locator('#details h2').textContent(), inspectorTitle);
    assert.equal(await page.evaluate(() => localStorage.getItem('atlas-evidence-board-layout-v2-1')), savedLayout);
  }
  console.log('PASS: Fit all cards frames every measured card at phone and desktop widths without moving or saving evidence.');

  for (const [width, height] of [[320,700], [768,1024], [1280,800]]) {
    await page.setViewportSize({ width, height });
    const layout = await page.evaluate(() => ({ width: innerWidth, content: document.documentElement.scrollWidth,
      buttons: [...document.querySelectorAll('#board-controls button')].map(el => {
        const rect = el.getBoundingClientRect(); return { left: rect.left, right: rect.right, height: rect.height };
      }) }));
    const searchSizing = await page.locator('#search').evaluate(el => ({
      font: getComputedStyle(el).fontSize, root: getComputedStyle(document.documentElement).fontSize,
      height: el.getBoundingClientRect().height, left: el.getBoundingClientRect().left,
      right: el.getBoundingClientRect().right
    }));
    assert.equal(searchSizing.font, width <= 650 ? searchSizing.root : '14px');
    if (width <= 650) {
      assert.ok(searchSizing.height >= 44 && searchSizing.left >= 0 && searchSizing.right <= width + 1);
      assert.ok(await page.locator('#cases button').first().evaluate(el=>el.getBoundingClientRect().height>=44),'wrapped long-title case retains minimum touch height');
      const currentBoard = await page.locator('.tile').allTextContents();
      await page.locator('#search').fill('No matching phone case');
      assert.equal(await page.locator('#cases button').count(), 0);
      await page.getByRole('button', { name: 'Clear search', exact: true }).click();
      assert.equal(await page.locator('#search').evaluate(el => el === document.activeElement), true);
      assert.equal(await page.locator('#cases button').count(), cases.length);
      assert.deepEqual(await page.locator('.tile').allTextContents(), currentBoard);
      const enlargedText = await page.addStyleTag({ content: ':root { font-size: 20px; }' });
      assert.equal(await page.locator('#search').evaluate(el => getComputedStyle(el).fontSize), '20px');
      assert.ok(await page.locator('#search').evaluate(el => el.getBoundingClientRect().right <= innerWidth + 1));
      await enlargedText.evaluate(el => el.remove());
    }
    if (layout.content > layout.width + 1) console.error(await page.locator('body *').evaluateAll(elements => elements.filter(el => el.getBoundingClientRect().right > innerWidth + 1).map(el => ({ tag: el.tagName, id: el.id, className: String(el.className), right: el.getBoundingClientRect().right })).slice(0, 20)));
    assert.ok(layout.content <= layout.width + 1, `horizontal overflow at ${width}px: ${layout.content}`);
    for (const button of layout.buttons) {
      assert.ok(button.left >= 0 && button.right <= width + 1, `toolbar control outside ${width}px pane`);
      if (width <= 650) assert.ok(button.height >= 44, 'phone control target is under 44px');
    }
  }
  await page.setViewportSize({ width: 320, height: 700 });
  await page.evaluate(() => { location.hash = '#case=unavailable'; });
  await page.waitForFunction(() => document.getElementById('case-link-status').textContent.includes('unavailable'));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true,
    'unavailable-case fallback with a long title must also wrap');
  console.log('PASS: long-title reflow at phone/tablet/desktop widths and phone target sizes.');

  // Exercise actual browser focus and recovery after a failed public-index request.
  await page.goto('https://board.example/evidence-board.html#case=1');
  rejectCaseRequest = true;
  await page.reload();
  const retry = page.locator('#retry-records');
  await retry.waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.getElementById('retry-records').getAttribute('aria-disabled') === 'false');
  assert.equal(failedCaseRequests, 1);
  assert.equal(await page.locator('#heading').textContent(), 'Evidence service unavailable');
  assert.match(await page.locator('#case-search-status').textContent(), /could not be loaded/);
  assert.match(await page.locator('#status').textContent(), /No sample evidence has been substituted/);
  assert.equal(await page.locator('.tile').count(), 0);
  assert.equal(await page.locator('#save').isDisabled(), true);
  assert.equal(await page.locator('#search').isDisabled(), true);
  assert.ok(await retry.evaluate(el => el.getBoundingClientRect().height >= 44), 'phone retry touch target');
  rejectCaseRequest = false;
  await retry.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('retry-records').hidden && !document.getElementById('save').disabled);
  assert.equal(await page.locator('#search').evaluate(el => el === document.activeElement), true);
  assert.equal(await page.locator('#heading').textContent(), cases[0].title);
  assert.equal(await page.locator('.tile').count(), 3);
  assert.match(await page.locator('#citation-count').textContent(), /Showing 2 of 2 unique indexed citation URLs/);
  assert.equal(await page.locator('#search').isEnabled(), true);
  assert.equal(failedCaseRequests, 1);
  console.log('PASS: native keyboard retry restores published fixture citations and search focus after an HTTP 503, without sample evidence.');
  caseBatch=Array.from({length:40},(_,i)=>({id:String(i+1),title:'Browse fixture '+String(i+1).padStart(2,'0')}));
  for(const mobile of [false,true]){
    const browseContext=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},hasTouch:mobile,isMobile:mobile});
    await browseContext.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw new DOMException('Denied fixture','NotAllowedError')}}}));
    const browse=await browseContext.newPage();await browse.route('**/*',fixtureRoute);
    browse.on('pageerror',e=>errors.push(e.message));
    await browse.goto('https://board.example/evidence-board.html#case=1');
    await browse.waitForFunction(()=>!document.getElementById('search').disabled);
    const more=browse.getByRole('button',{name:'Show more cases',exact:true});
    assert.equal(await browse.locator('#cases button').count(),18);
    if(mobile){
      for(const width of [320,390,650]){
        await browse.setViewportSize({width,height:844});
        const targets=await browse.locator('#cases button').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,height:r.height}}));
        assert.equal(targets.length,18);
        for(const target of targets){assert.ok(target.height>=44&&target.width>=44,'case touch target at '+width+'px');assert.ok(target.left>=0&&target.right<=width+1,'case target stays within viewport');}
        assert.equal(await browse.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      }
      await browse.setViewportSize({width:390,height:844});
      console.log('PASS: all 18 short-title case buttons meet 44px target size and fit at 320/390/650px.');
    }else assert.ok(await browse.locator('#cases button').first().evaluate(e=>e.getBoundingClientRect().height<44),'desktop retains compact case list');
    const originalBoard=await browse.locator('.tile').allTextContents(),originalUrl=browse.url();
    for(const [count,newId] of [[36,'19'],[40,'37']]){
      if(mobile)await more.tap();else await more.press('Enter');
      assert.equal(await browse.locator('#cases button').count(),count);
      assert.equal(await browse.evaluate(()=>document.activeElement.dataset.caseId),newId,'focus enters first newly revealed case');
      assert.match(await browse.locator('#case-search-status').textContent(),new RegExp(count+' of 40'));
      assert.equal(browse.url(),originalUrl);assert.deepEqual(await browse.locator('.tile').allTextContents(),originalBoard,'browsing does not replace the selected investigation');
    }
    assert.equal(await more.isVisible(),false,'hide control after all matches are shown');
    await browse.locator('#search').fill('Browse fixture 0');
    assert.equal(await browse.locator('#cases button').count(),9);assert.equal(await more.isVisible(),false);
    await browse.getByRole('button',{name:'Clear search',exact:true}).click();
    assert.equal(await browse.locator('#cases button').count(),18);assert.equal(await more.isVisible(),true);
    if(mobile)assert.ok(await more.evaluate(el=>el.getBoundingClientRect().height>=44));
    await browse.locator('#search').fill('No matching browse fixture');
    assert.equal(await browse.locator('#cases button').count(),0);assert.equal(await more.isVisible(),false);
    assert.equal(await browse.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    await browse.getByRole('button',{name:'Clear search',exact:true}).click();
    const destination=browse.locator('#cases button').nth(1);
    if(mobile)await destination.tap();else await destination.press('Enter');
    assert.equal(await browse.locator('#heading').textContent(),'Browse fixture 02');
    assert.equal(await browse.evaluate(()=>document.activeElement.id),'heading','explicit case selection arrives at investigation heading');
    assert.ok(browse.url().endsWith('#case=2'));
    assert.equal(await destination.getAttribute('aria-pressed'),'true');
    assert.equal(await browse.locator('#cases button').count(),18,'selection preserves search results');
    const arrival=await browse.locator('#heading').evaluate(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {top:r.top,bottom:r.bottom,height:innerHeight,outline:s.outlineStyle}});
    assert.ok(arrival.top>=0&&arrival.bottom<=arrival.height,'heading visible after selection');
    assert.equal(arrival.outline,'solid');
    await browse.keyboard.press('Tab');
    assert.equal(await browse.evaluate(()=>document.activeElement.id),'zin','next Tab enters board controls');
    await browse.keyboard.press('Escape');
    assert.equal(await browse.evaluate(()=>document.activeElement.id),'zin','Escape outside heading is unchanged');
    await browse.locator('#heading').press('Alt+Escape');
    assert.equal(await browse.evaluate(()=>document.activeElement.id),'heading','modified Escape is unchanged');
    const caseUrl=browse.url(),caseCards=await browse.locator('.tile').allTextContents();
    await browse.locator('#heading').press('Escape');
    assert.equal(await destination.evaluate(el=>el===document.activeElement),true,'Escape returns to selected case');
    await browse.locator('#search').fill('Browse fixture 01');
    await browse.locator('#heading').press('Escape');
    assert.equal(await browse.evaluate(()=>document.activeElement.id),'search','filtered-out case falls back to search');
    assert.equal(await browse.locator('#search').inputValue(),'Browse fixture 01');
    assert.equal(browse.url(),caseUrl);assert.deepEqual(await browse.locator('.tile').allTextContents(),caseCards);
    console.log('PASS: '+(mobile?'Mobile viewport':'Desktop')+' heading Escape restores case/search focus, preserves query/board/URL and ignores modified or outside Escape.');
    console.log('PASS: '+(mobile?'Mobile tap':'Desktop Enter')+' case selection focuses visible investigation heading, preserves results and continues to Zoom with Tab.');
    if(mobile){
      await browse.getByRole('button',{name:'Fit all cards',exact:true}).tap();
      const tappedCard=browse.locator('.tile').nth(1);
      await tappedCard.tap();
      const sourceHeading=browse.locator('#details h2');
      assert.equal(await sourceHeading.textContent(),'Different case citation');
      assert.equal(await sourceHeading.evaluate(el=>el===document.activeElement),true);
      assert.ok(await sourceHeading.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}),'touch selection scrolls the inspector heading into view');
      assert.equal(await tappedCard.getAttribute('aria-pressed'),'true');
      await browse.keyboard.press('Tab');
      assert.equal(await browse.evaluate(()=>document.activeElement.href),'https://records.example/other');
      await browse.keyboard.press('Escape');assert.equal(await tappedCard.evaluate(el=>el===document.activeElement),true);
      console.log('PASS: native mobile card tap focuses and reveals its inspector heading, next Tab reaches the exact source link and Escape returns to the selected card.');
    }
    await browse.locator('.tile').nth(1).press('Enter');
    const copy=browse.getByRole('button',{name:'Copy citation details',exact:true});
    if(mobile)await copy.tap();else await copy.press('Enter');
    const manual=browse.getByRole('textbox',{name:'Citation details for manual copying',exact:true});
    await manual.waitFor();assert.equal(await manual.getAttribute('readonly'),'');
    const manualText=await manual.inputValue();assert.match(manualText,/Different case citation/);assert.match(manualText,/https:\/\/records.example\/other/);
    assert.match(manualText,/not independently verified/);
    assert.equal(await manual.evaluate(el=>el===document.activeElement&&el.selectionStart===0&&el.selectionEnd===el.value.length),true);
    assert.ok(await manual.evaluate(el=>el.getBoundingClientRect().width<=innerWidth));
    if(mobile){
      for(const width of [320,390,650]){
        await browse.setViewportSize({width,height:844});
        assert.deepEqual(await manual.evaluate(el=>{const s=getComputedStyle(el);return [s.fontSize,s.lineHeight];}),['16px','24px']);
        const enlarged=await browse.addStyleTag({content:'html{font-size:20px}'});
        assert.deepEqual(await manual.evaluate(el=>{const s=getComputedStyle(el);return [s.fontSize,s.lineHeight];}),['20px','30px']);
        assert.equal(await manual.inputValue(),manualText);
        assert.equal(await manual.evaluate(el=>el===document.activeElement&&el.selectionEnd===el.value.length),true);
        assert.equal(await browse.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
        await enlarged.evaluate(el=>el.remove());
      }
      await browse.setViewportSize({width:651,height:844});
      assert.equal(await manual.evaluate(el=>getComputedStyle(el).fontSize),'14px','larger layout retains compact type');
      await browse.setViewportSize({width:390,height:844});
      console.log('PASS: manual citation uses 16px/24px and scales to 20px/30px root text at 320/390/650px, preserves payload/selection and page fit; larger layout stays compact.');
    }else assert.equal(await manual.evaluate(el=>getComputedStyle(el).fontSize),'14px');
    await copy.press('Enter');assert.equal(await browse.locator('.manual-citation').count(),1);
    await manual.press('Escape');assert.equal(await browse.locator('.tile').nth(1).evaluate(el=>el===document.activeElement),true);
    await browse.locator('.tile').first().press('Enter');assert.equal(await browse.locator('.manual-citation').count(),0);
    console.log('PASS: '+(mobile?'Mobile tap':'Desktop Enter')+' denied clipboard exposes one readonly selected citation with exact URL, Escape return and no stale field after case inspection.');
    await browse.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>new Promise(()=>{})}}));
    await browse.locator('.tile').nth(1).press('Enter');
    if(mobile)await copy.tap();else await copy.press('Enter');
    await manual.waitFor({timeout:8000});
    assert.match(await browse.locator('#details [role="status"]').textContent(),/Could not confirm citation copying/);
    assert.equal(await manual.inputValue(),manualText,'stalled recovery preserves the exact citation payload');
    assert.equal(await manual.evaluate(el=>el===document.activeElement&&el.selectionEnd===el.value.length),true);
    await manual.press('Escape');assert.equal(await browse.locator('.tile').nth(1).evaluate(el=>el===document.activeElement),true);
    await browse.locator('.tile').first().press('Enter');
    console.log('PASS: '+(mobile?'Mobile tap':'Desktop Enter')+' stalled clipboard offers selected manual citation after five seconds, reports unconfirmed copying and preserves Escape return.');
    const connections=browse.getByRole('link',{name:'Explore connections for Browse fixture 02 ↗',exact:true});
    assert.equal(await connections.getAttribute('href'),'./connection-explorer.html#case=2');
    assert.ok(await connections.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.width<=innerWidth;}));
    if(mobile)await connections.tap();else await connections.press('Enter');
    await browse.waitForURL('https://board.example/connection-explorer.html#case=2');
    assert.equal(await browse.title(),'Connection explorer fixture');
    console.log('PASS: '+(mobile?'Mobile tap':'Desktop Enter')+' named case-connections link follows the exact case destination.');
    await browseContext.close();
    console.log('PASS: '+(mobile?'Mobile tap':'Desktop Enter')+' Show more cases reveals 18/36/40, focuses first new result, preserves board/URL and resets on search.');
  }
  for(const width of [1280,390]){
    const directionPage=await browser.newPage({viewport:{width,height:844}});
    directionPage.on('pageerror',e=>errors.push(e.message));
    await directionPage.route('**/*',fixtureRoute);
    for(const [title,direction] of [['وثيقة الأرشيف — Archive 2026','rtl'],['מסמך ארכיון (2026)','rtl'],['Archive — وثيقة 2026','ltr']]){
      const prior=references[0].title;references[0].title=title;
      try{
        await directionPage.goto('https://board.example/evidence-board.html?direction-fixture='+encodeURIComponent(title)+'#case=1');
        await directionPage.waitForFunction(()=>!document.getElementById('search').disabled);
        const card=directionPage.locator('.tile').nth(1);
        assert.equal(await card.locator('strong').textContent(),title);
        assert.equal(await card.locator('strong').evaluate(el=>getComputedStyle(el).direction),direction);
        await card.press('Enter');
        const heading=directionPage.locator('#details h2');
        assert.equal(await heading.textContent(),title);
        assert.equal(await heading.evaluate(el=>getComputedStyle(el).direction),direction);
        assert.equal(await heading.evaluate(el=>el===document.activeElement),true);
        assert.equal(await directionPage.locator('#details a').first().getAttribute('href'),references[0].url);
        assert.equal(await directionPage.locator('#details .source-trace').evaluate(el=>getComputedStyle(el).direction),'ltr');
        assert.equal(await directionPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
        await heading.press('Escape');assert.equal(await card.evaluate(el=>el===document.activeElement),true);
      }finally{references[0].title=prior;}
    }
    await directionPage.close();
    console.log('PASS: '+width+'px Arabic, Hebrew and Latin-first citation titles choose their own direction, preserve exact text/URL, leave provenance LTR and retain Enter/Escape navigation without page overflow.');
  }
  for(const mobile of [false,true]){
    const context=await browser.newContext({viewport:{width:mobile?320:1280,height:844},hasTouch:mobile,isMobile:mobile});
    const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',fixtureRoute);
    await context.route('https://records.example/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Isolated direction fixture</title>'}));
    for(const [title,direction] of [['وثيقة الأرشيف — Archive 2026','rtl'],['מסמך ארכיון (2026)','rtl'],['Archive — وثيقة 2026','ltr']]){
      const prior=references[0].title;references[0].title=title;
      try{
        const readerUrl='https://board.example/paper-trails.html?direction-fixture='+encodeURIComponent(title)+'#case-1';
        await page.goto(readerUrl);
        const source=page.locator('#detail .source a').first();await source.filter({hasText:title}).waitFor();
        assert.equal(await source.textContent(),title+' ↗');
        assert.equal(await source.evaluate(el=>getComputedStyle(el).direction),direction);
        assert.equal(await page.locator('#detail .source p').first().evaluate(el=>getComputedStyle(el).direction),'ltr');
        assert.equal(await source.getAttribute('href'),references[0].url);
        const sourceOpened=page.waitForEvent('popup');
        if(mobile)await source.tap();else await source.press('Enter');
        const sourcePopup=await sourceOpened;await sourcePopup.waitForLoadState();assert.equal(sourcePopup.url(),references[0].url);await sourcePopup.close();
        const summary=page.locator('#documentTimeline summary').first();
        assert.equal(await summary.textContent(),title);assert.equal(await summary.evaluate(el=>getComputedStyle(el).direction),direction);
        if(mobile)await summary.tap();else await summary.press('Enter');
        assert.equal(await summary.evaluate(el=>el.parentElement.open),true);
        assert.equal(await summary.locator('..').locator('small').evaluate(el=>getComputedStyle(el).direction),'ltr');
        const record=page.getByRole('link',{name:'Read record '+title+' Fixture archive',exact:true});
        assert.equal(await record.getAttribute('href'),references[0].url);
        if(!mobile){await summary.press('Tab');assert.equal(await record.evaluate(el=>el===document.activeElement),true);}
        const recordOpened=page.waitForEvent('popup');if(mobile)await record.tap();else await record.press('Enter');
        const recordPopup=await recordOpened;await recordPopup.waitForLoadState();assert.equal(recordPopup.url(),references[0].url);await recordPopup.close();
        assert.equal(page.url(),readerUrl);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      }finally{references[0].title=prior;}
    }
    await context.close();
    console.log('PASS: '+(mobile?'320px touch':'Desktop keyboard')+' Paper Trails Arabic, Hebrew and Latin-first source/disclosure titles select their own direction, keep metadata LTR, and open exact ordinary/timeline URLs without overflow or reader navigation.');
  }
  references.push(...Array.from({length:13},(_,i)=>({case_id:'3',title:'Overflow record '+i,url:'https://records.example/overflow/'+i})));
  for(const mobile of [false,true]){
    const trailContext=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},hasTouch:mobile,isMobile:mobile});
    const trailPage=await trailContext.newPage();trailPage.on('pageerror',e=>errors.push(e.message));await trailPage.route('**/*',fixtureRoute);
    await trailPage.goto('https://board.example/evidence-board.html#case=3');
    await trailPage.waitForFunction(()=>!document.getElementById('search').disabled);
    assert.match(await trailPage.locator('#citation-count').textContent(),/Showing 12 of 13/);
    const archive=trailPage.getByRole('link',{name:'Read Browse fixture 03 in Paper Trails →',exact:true});
    assert.equal(await archive.getAttribute('href'),'./paper-trails.html#case-3');
    assert.ok(await archive.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.width<=innerWidth;}));
    if(mobile)await archive.tap();else await archive.press('Enter');
    await trailPage.waitForURL('https://board.example/paper-trails.html#case-3');
    await trailPage.locator('#detail h2').filter({hasText:'Browse fixture 03'}).waitFor();
    assert.equal(await trailPage.locator('#detail .source').count(),13,'real Paper Trails renderer exposes the record beyond the board cap');
    assert.equal(await trailPage.locator('#detail .source a').last().getAttribute('href'),'https://records.example/overflow/12');
    assert.equal(await trailPage.locator('#detail').evaluate(el=>el===document.activeElement),true);
    const boardReturn=trailPage.getByRole('link',{name:'Open Browse fixture 03 on the evidence board →',exact:true});
    assert.equal(await boardReturn.getAttribute('href'),'./evidence-board.html#case=3');
    assert.ok(await boardReturn.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.width<=innerWidth;}));
    await trailPage.keyboard.press('Tab');assert.equal(await boardReturn.evaluate(el=>el===document.activeElement),true,'first Tab from reader reaches contextual board link');
    if(mobile)await boardReturn.tap();else await boardReturn.press('Enter');
    await trailPage.waitForURL('https://board.example/evidence-board.html#case=3');
    await trailPage.waitForFunction(()=>!document.getElementById('search').disabled);
    assert.equal(await trailPage.locator('#heading').textContent(),'Browse fixture 03');
    assert.equal(await trailPage.locator('#cases button[aria-pressed="true"]').textContent(),'Browse fixture 03');
    assert.match(await trailPage.locator('#citation-count').textContent(),/Showing 12 of 13/);
    console.log('PASS: '+(mobile?'Mobile tap':'Desktop Enter')+' Paper Trails return link is first in reader Tab order, meets 44px target and reopens the exact selected board case.');
    await trailContext.close();
    console.log('PASS: '+(mobile?'Mobile tap':'Desktop Enter')+' case-named Paper Trails link reaches the real matching case reader and all 13 fixture records beyond the board display cap.');
  }
  // Recovery must clear both controls, retain the reader and restore a useful Tab path.
  caseBatch=[{id:'1',title:'Recovery Alpha',category:'First topic'},{id:'2',title:'Recovery Beta',category:'Second topic'}];
  for(const mobile of [false,true]){
    const context=await browser.newContext({viewport:mobile?{width:320,height:700}:{width:1280,height:800},hasTouch:mobile,isMobile:mobile});
    const recovery=await context.newPage();recovery.on('pageerror',e=>errors.push(e.message));await recovery.route('**/*',fixtureRoute);
    await recovery.goto('https://board.example/paper-trails.html#case-1');
    await recovery.locator('#detail h2').filter({hasText:'Recovery Alpha'}).waitFor();
    const search=recovery.getByRole('searchbox',{name:'Search cases',exact:true});
    const topic=recovery.getByRole('combobox',{name:'Filter topic',exact:true});
    const backToList=recovery.getByRole('button',{name:'Back to case list',exact:true});
    assert.ok(await backToList.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.width<=innerWidth;}));
    assert.equal(await backToList.getAttribute('aria-keyshortcuts'),'Escape');
    assert.equal(await backToList.locator('kbd').textContent(),'Esc');
    const initialReader=await recovery.locator('#detail').innerHTML(), initialRoute=recovery.url();
    for(const origin of ['#detail','#detail .source a']){
      await recovery.locator('#caseList [data-case="1"]').press('Enter');
      await recovery.locator(origin).first().press('Escape');
      assert.equal(await recovery.locator('#caseList [data-case="1"]').evaluate(el=>el===document.activeElement),true);
      await recovery.waitForFunction(()=>{const r=document.activeElement.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;});
      assert.equal(await recovery.locator('#detail').innerHTML(),initialReader);assert.equal(recovery.url(),initialRoute);
    }
    await recovery.locator('#caseList [data-case="1"]').press('Enter');
    for(const key of ['Shift+Escape','Control+Escape','Alt+Escape','Meta+Escape']){
      await recovery.locator('#detail').press(key);
      assert.equal(await recovery.locator('#detail').evaluate(el=>el===document.activeElement),true,'modified Escape remains untouched');
    }
    const disclosure=recovery.locator('#documentTimeline summary').first();
    await disclosure.press('Enter');await disclosure.press('Escape');
    assert.equal(await disclosure.evaluate(el=>el===document.activeElement),true,'nested native disclosure keeps focus');
    await disclosure.press('Enter');
    await topic.selectOption('Second topic');await search.fill('Recovery Beta');
    await recovery.locator('#detail').press('Escape');
    assert.equal(await search.evaluate(el=>el===document.activeElement),true,'filtered selected case falls back to search');
    assert.equal(await search.inputValue(),'Recovery Beta');assert.equal(await topic.inputValue(),'Second topic');
    assert.equal(await recovery.locator('#detail').innerHTML(),initialReader);assert.equal(recovery.url(),initialRoute);
    await topic.press('Escape');assert.equal(await topic.evaluate(el=>el===document.activeElement),true,'Escape outside reader remains native');
    await topic.selectOption('');await search.fill('');
    await recovery.locator('#caseList [data-case="1"]').press('Enter');
    console.log('PASS: '+(mobile?'320px mobile keyboard viewport':'Desktop')+' scoped reader Escape returns visible selected-case focus or filtered-case search, preserves reader/query/topic/URL, and ignores modifiers, native disclosures and outside events.');

    await recovery.keyboard.press('Tab');await recovery.keyboard.press('Tab');
    assert.equal(await backToList.evaluate(el=>el===document.activeElement),true,'reader Tab sequence reaches Back to case list');
    if(mobile)await backToList.tap();else await backToList.press('Enter');
    assert.equal(await recovery.locator('#caseList [data-case="1"]').evaluate(el=>el===document.activeElement),true);
    await recovery.waitForFunction(()=>{const el=document.querySelector('#caseList [data-case="1"]');const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;});
    // Preserve filters when returning; hidden selected cards fall back to editable search.
    await topic.selectOption('Second topic');await search.fill('Recovery Beta');
    if(mobile)await backToList.tap();else await backToList.press('Space');
    assert.equal(await search.evaluate(el=>el===document.activeElement),true);
    assert.equal(await search.inputValue(),'Recovery Beta');assert.equal(await topic.inputValue(),'Second topic');
    assert.equal(await recovery.locator('#detail h2').textContent(),'Recovery Alpha');
    assert.equal(recovery.url(),'https://board.example/paper-trails.html#case-1');
    await topic.selectOption('');await search.fill('');
    // Opening a different card updates the return destination to that selected case.
    await recovery.locator('#caseList [data-case="2"]').press('Enter');
    if(mobile)await backToList.tap();else await backToList.press('Enter');
    assert.equal(await recovery.locator('#caseList [data-case="2"]').evaluate(el=>el===document.activeElement),true);
    const source=recovery.locator('#detail .source a').first();
    assert.equal(await source.textContent(),'Different case citation ↗');
    assert.equal(await source.getAttribute('href'),'https://records.example/other');
    assert.equal(await source.getAttribute('target'),'_blank');
    assert.equal(await source.getAttribute('rel'),'noopener noreferrer');
    assert.ok(await source.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.width>=44&&r.width<=innerWidth;}),'short citation has a full 44px source target');
    const tabHint=recovery.locator('#source-tab-hint');
    assert.equal(await tabHint.count(),1);assert.equal(await tabHint.isVisible(),true);
    assert.equal(await tabHint.textContent(),'Source links open in a new tab.');
    const readerAX=await context.newCDPSession(recovery);
    const sourceAX=(await readerAX.send('Accessibility.getFullAXTree')).nodes.find(n=>n.role?.value==='link'&&n.name?.value==='Different case citation ↗');
    assert.equal(sourceAX?.description?.value,'Source links open in a new tab.','source warning reaches Chromium accessibility tree without changing its name');
    const currentReader=await recovery.locator('#detail').innerHTML(), currentUrl=recovery.url();
    await context.route('https://records.example/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Isolated source target fixture</title>'}));
    // Follow the native reader Tab order: board link, list return, then first citation.
    await recovery.locator('#caseList [data-case="2"]').press('Enter');
    await recovery.keyboard.press('Tab');await recovery.keyboard.press('Tab');await recovery.keyboard.press('Tab');
    assert.equal(await source.evaluate(el=>el===document.activeElement),true);
    const popupOpened=recovery.waitForEvent('popup');
    if(mobile)await source.tap();else await source.press('Enter');
    const popup=await popupOpened;await popup.waitForLoadState();
    assert.equal(popup.url(),'https://records.example/other');await popup.close();
    assert.equal(recovery.url(),currentUrl);assert.equal(await recovery.locator('#detail').innerHTML(),currentReader);
    assert.equal(await recovery.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    console.log('PASS: '+(mobile?'320px mobile tap':'Desktop Enter and native Tab')+' Paper Trails 44px source target opens the exact isolated URL in a new tab and preserves the selected reader.');
    await recovery.locator('#caseList [data-case="1"]').press('Enter');
    const timelineSummary=recovery.locator('#documentTimeline summary').first();
    assert.ok(await timelineSummary.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.width>=44&&r.width<=innerWidth;}),'timeline disclosure has a full 44px target');
    for(const action of (mobile?['tap']:['Enter','Space'])){
      if(action==='tap')await timelineSummary.tap();else await timelineSummary.press(action);
      assert.equal(await timelineSummary.evaluate(el=>el.parentElement.open),true,'native disclosure opens');
      assert.equal(await timelineSummary.evaluate(el=>el===document.activeElement),true,'disclosure retains focus');
      if(!mobile)assert.equal(await timelineSummary.evaluate(el=>{const s=getComputedStyle(el);return el.matches(':focus-visible')&&s.outlineStyle==='solid'&&parseFloat(s.outlineWidth)>=3;}),true,'keyboard disclosure focus is clearly outlined');
      if(action==='tap')await timelineSummary.tap();else await timelineSummary.press(action);
      assert.equal(await timelineSummary.evaluate(el=>el.parentElement.open),false,'same native action closes disclosure');
      assert.equal(recovery.url(),'https://board.example/paper-trails.html#case-1');
    }
    if(mobile)await timelineSummary.tap();else await timelineSummary.press('Enter');
    console.log('PASS: '+(mobile?'320px mobile tap':'Desktop Enter/Space')+' timeline disclosure has a 44px target, toggles natively with retained focus/route and clear keyboard outline.');
    const timelineLink=recovery.getByRole('link',{name:'Read record Browser fixture citation Fixture archive',exact:true});
    assert.equal(await timelineLink.count(),1,'record title and publisher distinguish timeline links');
    assert.ok(await timelineLink.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.width>=44&&r.width<=innerWidth;}));
    assert.equal(await timelineLink.getAttribute('href'),references[0].url);
    assert.equal(await timelineLink.getAttribute('rel'),'noopener noreferrer');
    assert.equal(await tabHint.count(),1,'case switches replace the shared warning without duplicate IDs');
    const timelineAX=(await readerAX.send('Accessibility.getFullAXTree')).nodes.find(n=>n.role?.value==='link'&&n.name?.value==='Read record Browser fixture citation Fixture archive');
    assert.equal(timelineAX?.description?.value,'Source links open in a new tab.','timeline warning reaches Chromium accessibility tree while retaining title/publisher name');
    await readerAX.detach();
    console.log('PASS: '+(mobile?'320px mobile':'Desktop')+' reader and timeline links expose a visible new-tab warning and computed accessibility description without changing names or exact destinations.');

    if(!mobile){await timelineSummary.press('Tab');assert.equal(await timelineLink.evaluate(el=>el===document.activeElement),true);}
    const timelineOpened=recovery.waitForEvent('popup');
    if(mobile)await timelineLink.tap();else await timelineLink.press('Enter');
    const timelinePopup=await timelineOpened;await timelinePopup.waitForLoadState();
    assert.equal(timelinePopup.url(),references[0].url);await timelinePopup.close();
    assert.equal(await recovery.locator('#detail h2').textContent(),'Recovery Alpha');
    assert.equal(recovery.url(),'https://board.example/paper-trails.html#case-1');
    assert.equal(await recovery.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    console.log('PASS: '+(mobile?'320px mobile tap':'Desktop Enter and native Tab')+' timeline record has a 44px target, visible title/publisher accessible name and exact isolated new-tab source destination while retaining the reader.');
    console.log('PASS: '+(mobile?'320px mobile tap':'Desktop Enter/Space and native Tab')+' Paper Trails Back to case list restores selected card focus/visibility, follows changed selection and falls back to search without clearing filters or the reader.');
    const reader=await recovery.locator('#detail').innerHTML(), url=recovery.url();
    assert.equal(await recovery.getByRole('button',{name:'Browse all cases',exact:true}).count(),0);
    for(const action of (mobile?['tap']:['Enter','Space'])){
      await topic.selectOption('Second topic');await search.fill('Recovery Alpha');
      assert.equal(await search.evaluate(el=>el===document.activeElement),true,'filtering does not steal typing focus');
      assert.equal(await recovery.locator('#caseList [data-case]').count(),0);
      assert.equal(await recovery.locator('#resultCount').textContent(),'0 matches');
      const reset=recovery.getByRole('button',{name:'Browse all cases',exact:true});
      assert.ok(await reset.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.width<=innerWidth;}));
      if(action==='tap')await reset.tap();else{await search.press('Tab');await recovery.keyboard.press('Tab');assert.equal(await reset.evaluate(el=>el===document.activeElement),true);await recovery.keyboard.press(action);}
      assert.equal(await search.inputValue(),'');assert.equal(await topic.inputValue(),'');
      assert.equal(await recovery.locator('#caseList [data-case]').count(),2);
      assert.equal(await recovery.locator('#resultCount').textContent(),'2 matches');
      assert.equal(await search.evaluate(el=>el===document.activeElement),true,'removed button transfers focus to search');
      assert.equal(await recovery.locator('#detail').innerHTML(),reader,'recovery retains selected reader and exact source links');
      assert.equal(recovery.url(),url,'recovery preserves selected case URL');
      assert.equal(await reset.count(),0,'recovery action disappears when cases return');
      await search.press('Tab');await recovery.keyboard.press('Tab');assert.equal(await recovery.locator('#caseList [data-case]').first().evaluate(el=>el===document.activeElement),true);
      assert.equal(await recovery.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    }
    await search.fill('no-match-query');
    const reset=recovery.getByRole('button',{name:'Browse all cases',exact:true});
    if(mobile)await reset.tap();else await reset.press('Enter');
    assert.equal(await recovery.locator('#caseList [data-case]').count(),2,'query-only empty results also recover');
    // An unresolved or malformed route must not silently keep a stale reader.
    for(const hash of ['#case-999999','#case-%E0%A4%A']){
      await recovery.goto('https://board.example/paper-trails.html'+hash);
      await recovery.getByRole('heading',{name:'Case not found',exact:true}).waitFor();
      assert.equal(await recovery.getByRole('region',{name:'Case not found',exact:true}).evaluate(el=>el===document.activeElement),true);
      assert.equal(await recovery.locator('#detail').evaluate(el=>el===document.activeElement),true);
      assert.equal(await recovery.locator('#caseList [aria-pressed="true"]').count(),0);
      assert.equal(await recovery.locator('#detail .source').count(),0);
      assert.equal(recovery.url(),'https://board.example/paper-trails.html'+hash);
      const find=recovery.getByRole('button',{name:'Search case library',exact:true});
      assert.ok(await find.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.width<=innerWidth;}));
      await recovery.keyboard.press('Tab');assert.equal(await find.evaluate(el=>el===document.activeElement),true);
      if(mobile)await find.tap();else await find.press('Enter');
      assert.equal(await search.evaluate(el=>el===document.activeElement),true);
      await search.fill('Recovery Beta');
      await recovery.locator('#caseList [data-case="2"]').press('Enter');
      assert.equal(await recovery.locator('#detail h2').textContent(),'Recovery Beta');
      assert.equal(recovery.url(),'https://board.example/paper-trails.html#case-2');
      assert.equal(await recovery.locator('#detail .source a').first().getAttribute('href'),'https://records.example/other');
    }
    console.log('PASS: '+(mobile?'320px mobile tap':'Desktop Enter and native Tab')+' missing/malformed Paper Trails routes focus an honest unavailable notice, clear stale selection/source content and recover through search to the exact case.');
    await context.close();
    console.log('PASS: '+(mobile?'320px mobile tap':'Desktop Enter/Space and native Tab')+' Paper Trails Browse all cases clears search/topic, announces restored count, returns search focus and preserves selected reader/URL without overflow.');
  }
  for(const mobile of [false,true]){
    for(const hash of ['', '#case-1']){
      rejectCaseRequest=true;
      const context=await browser.newContext({viewport:mobile?{width:320,height:700}:{width:1280,height:800},hasTouch:mobile,isMobile:mobile});
      const retryPage=await context.newPage();retryPage.on('pageerror',e=>errors.push(e.message));await retryPage.route('**/*',fixtureRoute);
      await retryPage.goto('https://board.example/paper-trails.html'+hash);
      const retry=retryPage.getByRole('button',{name:'Retry archive',exact:true});await retry.waitFor();
      assert.equal(await retryPage.locator('#summary').getAttribute('role'),'status');
      assert.equal(await retryPage.getByRole('heading',{name:'Case not found',exact:true}).count(),0,'request failure is not a missing-case claim');
      assert.ok(await retry.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.width<=innerWidth;}));
      await retryPage.getByRole('searchbox',{name:'Search cases',exact:true}).fill('Recovery');
      const before=failedCaseRequests;
      if(mobile)await retry.tap();else await retry.press('Enter');
      await retryPage.waitForFunction(()=>document.querySelector('[data-retry-archive]')===document.activeElement);
      assert.equal(failedCaseRequests,before+1,'one failed retry issues one case request');
      rejectCaseRequest=false;
      if(mobile)await retry.tap();else await retry.press('Enter');
      await retryPage.waitForFunction(()=>document.getElementById('summary').textContent.includes('case files'));
      assert.equal(await retry.count(),0);
      assert.equal(await retryPage.locator('#caseList [data-case]').count(),2);
      assert.equal(await retryPage.getByRole('searchbox',{name:'Search cases',exact:true}).inputValue(),'Recovery');
      assert.equal(retryPage.url(),'https://board.example/paper-trails.html'+hash);
      assert.equal(await retryPage.evaluate(()=>document.activeElement.id),hash?'detail':'search');
      if(hash)assert.equal(await retryPage.locator('#detail .source a').first().getAttribute('href'),references[0].url);
      assert.equal(await retryPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      await context.close();
    }
    console.log('PASS: '+(mobile?'320px mobile tap':'Desktop Enter')+' archive Retry recovers after HTTP 503, retains query/route, restores search or linked-reader focus, and keeps repeated failures retryable without a missing-case claim.');
  }
  // Use native HTTP, fetch and timers: exercise stalls before headers and during JSON consumption.
  let archiveStall='';
  archiveServer=createServer((req,res)=>{
    if(archiveStall&&req.url===(archiveStall==='body'?'/paper-trails-data.json':'/functions/v1/evidence-atlas/api/cases')){
      if(archiveStall==='body'){res.writeHead(200,{'content-type':'application/json'});res.write('[');}
      archiveServer.emit('stall',{response:res});return;
    }
    if(req.url==='/paper-trails.html'){
      res.writeHead(200,{'content-type':'text/html'});
      res.end(paperTrailsHtml.replace("https://nxlffnplqdobfqxogmxo.supabase.co/functions/v1/","/functions/v1/"));return;
    }
    if(req.url==='/functions/v1/evidence-atlas/api/cases'||req.url==='/paper-trails-data.json'){
      res.writeHead(200,{'content-type':'application/json'});
      res.end(JSON.stringify(req.url.endsWith('/cases')?caseBatch:{references}));return;
    }
    res.writeHead(req.url==='/favicon.ico'?204:404);res.end();
  });
  await new Promise(resolve=>archiveServer.listen(0,'127.0.0.1',resolve));
  const archiveOrigin='http://127.0.0.1:'+archiveServer.address().port;
  for(const mobile of [false,true]){
    const context=await browser.newContext({viewport:mobile?{width:320,height:700}:{width:1280,height:800},hasTouch:mobile,isMobile:mobile});
    const nativePage=await context.newPage();nativePage.on('pageerror',e=>errors.push(e.message));
    await nativePage.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin===archiveOrigin)return route.continue();
      if(url.hostname==='fonts.googleapis.com'||url.hostname==='fonts.gstatic.com')return route.fulfill({contentType:'text/css',body:''});
      unexpected.push(url.href);return route.abort();
    });
    for(const kind of ['headers','body']){
      archiveStall=kind;
      const arrived=once(archiveServer,'stall',{signal:AbortSignal.timeout(10000)});
      if(nativePage.url()===archiveOrigin+'/paper-trails.html#case-1')await nativePage.reload();
      else await nativePage.goto(archiveOrigin+'/paper-trails.html#case-1');
      const [stalled]=await arrived;
      assert.equal(stalled.response.headersSent,kind==='body','native server reached the intended response phase');
      await nativePage.locator('#summary').filter({hasText:'Loading archive…'}).waitFor();
      assert.equal(await nativePage.locator('#search').isDisabled(),true);
      await nativePage.locator('#summary').filter({hasText:'Archive request timed out'}).waitFor({timeout:20000});
      assert.equal(await nativePage.locator('#search').isEnabled(),true);
      assert.equal(await nativePage.locator('#topic').isEnabled(),true);
      assert.equal(await nativePage.getByRole('heading',{name:'Case not found',exact:true}).count(),0);
      assert.equal(await nativePage.locator('#caseList [data-case]').count(),0);
      assert.equal(await nativePage.locator('#detail .source').count(),0);
      assert.match(await nativePage.locator('#caseList').textContent(),/did not respond in time/);
      const retry=nativePage.getByRole('button',{name:'Retry archive',exact:true});
      assert.ok(await retry.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.width<=innerWidth;}));
      await nativePage.locator('#search').fill('Recovery');
      archiveStall='';stalled.response.destroy();
      if(mobile)await retry.tap();else await retry.press('Enter');
      await nativePage.locator('#detail h2').filter({hasText:'Recovery Alpha'}).waitFor();
      assert.equal(await nativePage.locator('#search').inputValue(),'Recovery');
      assert.equal(nativePage.url(),archiveOrigin+'/paper-trails.html#case-1');
      assert.equal(await nativePage.evaluate(()=>document.activeElement.id),'detail');
      assert.equal(await nativePage.locator('#detail .source a').first().getAttribute('href'),references[0].url);
      assert.equal(await retry.count(),0);
      assert.equal(await nativePage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      console.log('PASS: '+(mobile?'320px mobile tap':'Desktop Enter')+' native archive '+kind+' timeout releases controls and Retry restores query, linked reader, focus and exact source URL.');
    }
    await nativePage.waitForTimeout(13000); // A leftover success deadline must not replace the recovered reader.
    assert.match(await nativePage.locator('#summary').textContent(),/2 case files/);
    assert.equal(await nativePage.locator('#detail h2').textContent(),'Recovery Alpha');
    assert.equal(await nativePage.getByRole('button',{name:'Retry archive',exact:true}).count(),0);
    console.log('PASS: '+(mobile?'Mobile':'Desktop')+' recovered archive remains usable beyond its prior deadline.');
    await context.close();
  }
  assert.deepEqual(errors, [], 'no uncaught frontend exceptions');
  assert.deepEqual(unexpected, [], 'all requests use fixtures; no production data or outgoing source requests');
  console.log('PASS: no uncaught page errors or unexpected requests.');
} finally {
  if(archiveServer){archiveServer.closeAllConnections();await new Promise(resolve=>archiveServer.close(resolve));}
  await browser.close();
}
