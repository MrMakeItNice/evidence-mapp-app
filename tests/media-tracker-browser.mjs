import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {validatePublicMediaExport} from '../media-tracker.mjs';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {resolve,extname} from 'node:path';
const fixtureURL='https://example.invalid';
const date='2026-12-02T20:00:00.000Z'; // Stable source date; each page uses the same fixture clock.
const location={kind:'publisher',lat:0,lon:-90,label:'Synthetic fixture point',basis:'Browser test only; not evidence',source_url:fixtureURL+'/place',review_status:'verified'};
const story=(id,extra={})=>({id,original_url:fixtureURL+'/'+id,outlet:'Fixture outlet A',headline_original:'Synthetic water story '+id,language:'en',publisher_country:'Fixture country',attribution_url:'https://rights.documentation.public-source.example.invalid/terms?ref=fixture#rights',publication_status:'published',editorial_status:'cleared_for_public_index',published_at:date,tone:'positive',tone_rationale:'Synthetic only',coverage_group:'water',publisher_location:location,...extra});
const feed={schema_version:1,kind:'public_media_reports',checked_at:date,coverage_note:'Synthetic browser fixture, not live data. '.repeat(8)+'<img src=x>',reports:[story('a',{author:'Synthetic <author> & credit',correction_url:fixtureURL+'/correction?edition=local#notice',publication_time_source_url:fixtureURL+'/rss?edition=local#entry'}),story('b',{tone:'negative',outlet:'Fixture outlet B',language:'es',headline_original:'Agua',headline_translated:'Water',translation_attribution:'Synthetic translation'}),story('c',{tone:'neutral',publisher_location:null}),story('old',{published_at:null,published_date_reported:'2000-01-01',tone:'uncertain',publisher_location:null})]};
// Structural preflight checks before launching the browser.
assert.equal(validatePublicMediaExport(feed).reports[0].publication_time_source_url,fixtureURL+'/rss?edition=local#entry');
assert.equal(validatePublicMediaExport(feed).reports[1].publication_time_source_url,null);
for(const invalid of ['http://example.invalid/feed','https://user:pass@example.invalid/feed','javascript:alert(1)',42])
 assert.throws(()=>validatePublicMediaExport({...feed,reports:[story('bad',{publication_time_source_url:invalid})]}));
// Native HTTP stalls cover fetch headers AND body consumption; no mocked fetch promises.
let stallMode='';
const stallServer=createServer((req,res)=>{
 if(req.url==='/public-media-reports.json'&&stallMode){
  const state={response:res};
  if(stallMode==='body'){
   res.writeHead(200,{'content-type':'application/json'});
   res.write('{"schema_version":'); // Deliberately unfinished JSON stream.
  }
  stallServer.emit('stall',state);return;
 }
 try{
  const file=resolve('.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(!file.startsWith(process.cwd()+'/'))throw Error('Outside fixture root');
  const types={'.html':'text/html','.mjs':'application/javascript','.js':'application/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
  const body=readFileSync(file);res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream'});res.end(body);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>stallServer.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+stallServer.address().port;
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const mobile of [false,true]){
  const context=await browser.newContext(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1360,height:900}});
  const page=await context.newPage();
  await page.clock.setFixedTime(new Date(date)); // Keep native timers running across both viewport passes.
  let unavailable=false,invalid=false,stale=false,older=false,empty=false,replacementFeed=false,bidiFixture=false,fallbackLanguage='',feedRequests=0;
  let timedPublication='2000-01-01T12:00:00Z';
  let holdSearchModule=true,releaseSearchModule,holdFeed;
  const searchModuleGate=new Promise(resolve=>{releaseSearchModule=resolve;});
  // Observe the real request signals to check deadline cleanup after a successful retry.
  await page.addInitScript(()=>{
   window.globeClears=0;
   for(const gl of [window.WebGLRenderingContext,window.WebGL2RenderingContext]){
    if(!gl)continue;
    const clear=gl.prototype.clear;
    gl.prototype.clear=function(mask){
     if(this.canvas.id==='earth')window.globeClears++;
     return clear.call(this,mask);
    };
   }
   const nativeFetch=window.fetch;window.mediaRequestSignals=[];
   window.fetch=(input,options)=>{if(input==='./public-media-reports.json')window.mediaRequestSignals.push(options.signal);return nativeFetch(input,options);};
  });
  await page.route('**/*',async route=>{
    const url=route.request().url();
    if(url===base+'/media-tracker-ui.mjs'&&holdSearchModule)await searchModuleGate;
    if(url===base+'/public-media-reports.json'){
      feedRequests++;
      if(holdFeed)await holdFeed;
      if(stallMode)return route.continue();
      const exported=bidiFixture?{...feed,reports:[story('bidi',{language:'ar',headline_original:'(2026) عنوان تجريبي C++',headline_translated:'(2026) Synthetic C++ headline',translation_attribution:'Synthetic test translation'})]}:replacementFeed?{...feed,reports:[story('replacement',{language:'pt',publisher_country:'Other country',outlet:'Other outlet'})]}:fallbackLanguage?{...feed,reports:[story('language-fixture',{language:fallbackLanguage})]}:empty?{...feed,reports:[]}:older?{...feed,reports:feed.reports.map(r=>({...r,published_at:r.published_at?timedPublication:null,published_date_reported:r.published_at?null:'2026-12-02'}))}:invalid?{...feed,reports:[...feed.reports,story('d',{editorial_status:'pending',headline_original:'Private fixture never visible'})]}:stale?{...feed,checked_at:'2000-01-01T00:00:00Z'}:feed;
      return route.fulfill({status:unavailable?503:200,contentType:'application/json',body:JSON.stringify(exported)});
    }
    if(url.includes('cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js'))return route.fulfill({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:readFileSync('node_modules/three/build/three.module.js','utf8')});
    if(url.startsWith(base+'/'))return route.continue();
    return route.abort();
  });
  await page.goto(base+'/index.html',{waitUntil:'commit'});
  await page.locator('#ea-opening-skip').waitFor({state:'visible'});
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'ea-opening-skip','intro keyboard navigation reaches Skip intro instead of the background skip link');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'ea-opening-next','Tab continues inside the native intro dialog');
  await page.keyboard.press('Shift+Tab');await page.keyboard.press('Enter');
  let earlyNavigations=0;
  const countEarlyNavigation=frame=>{if(frame===page.mainFrame())earlyNavigations++;};
  page.on('framenavigated',countEarlyNavigation);
  assert.equal(await page.locator('#media-search').getAttribute('data-media-ready'),null);
  await page.locator('#media-query').fill('cancel this search');await page.keyboard.press('Enter');
  await page.locator('#media-clear').click();
  assert.equal(await page.locator('#media-query').inputValue(),'');
  assert.equal(await page.locator('#media-search').getAttribute('data-pending-query'),null,'Clear cancels an early pending search');
  await page.locator('#media-query').fill('no fixture match');await page.keyboard.press('Enter');
  await page.locator('#media-status').filter({hasText:'Loading search tools; your search will run when ready.'}).waitFor();
  await page.locator('#media-query').fill('Agua');
  if(mobile)await page.getByRole('button',{name:'Search stories',exact:true}).tap();else await page.getByRole('button',{name:'Search stories',exact:true}).click();
  await page.locator('#media-query').fill('unsent next search');
  assert.equal(await page.locator('#media-search').getAttribute('data-pending-query'),'Agua','latest explicit submission replaces the earlier one');
  assert.equal(feedRequests,0,'no feed fetch or query navigation before the module is ready');
  holdSearchModule=false;releaseSearchModule();
  await page.locator('#media-status').filter({hasText:'1 indexed reports'}).waitFor();
  assert.equal(earlyNavigations,0,'early Enter/click does not reload or navigate the document');
  page.off('framenavigated',countEarlyNavigation);
  assert.equal(feedRequests,1,'queued search uses the initial export exactly once');
  assert.equal(await page.locator('#media-query').inputValue(),'unsent next search','handoff preserves later unsent typing');
  assert.equal(await page.locator('#media-results h4').textContent(),'Agua');
  assert.equal(await page.locator('#media-search').getAttribute('data-pending-query'),null,'pending query removed after handoff');
  assert.equal(await page.locator('#media-search').getAttribute('data-media-ready'),'1');
  await page.locator('#media-query').press('Enter');
  await page.locator('#media-status').filter({hasText:'0 indexed reports'}).waitFor();
  assert.equal(feedRequests,1,'ready-state submit uses the local index without another fetch');
  await page.locator('#media-clear').click();await page.locator('#media-status').filter({hasText:'3 indexed reports'}).waitFor();
  const queryInstructions='Search a date (YYYY-MM-DD) to include publisher-date-only records and earlier days.';
  const queryAX=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
  const searchAX=queryAX.nodes.find(n=>!n.ignored&&n.role?.value==='searchbox'&&n.name?.value==='Search stories, topics, outlets, dates or locations');
  assert.ok(searchAX,'search keeps its native role and existing visible label');
  assert.equal(searchAX.description?.value,queryInstructions,'date format and date-only retrieval instructions are exposed as the search description');
  assert.equal(await page.locator('#media-date-search-help').isVisible(),true,'the associated instructions remain visible to everyone');
  console.log((mobile?'Mobile viewport':'Desktop')+' date-search instructions exposed in native accessibility tree with unchanged visible label passed.');
  console.log((mobile?'Mobile touch':'Desktop keyboard')+' delayed-module early Enter/submit, latest-query handoff, no reload, unsent-edit preservation and normal ready search passed.');
  await page.locator('#top').focus(); // Match the intro exit position before returning-session checks.
  await page.reload(); // The dismissed intro stays dismissed for this session.
  assert.equal(await page.locator('#ea-opening').isVisible(),false);
  await page.locator('#media-status').filter({hasText:'3 indexed reports'}).waitFor();
  const skip=page.getByRole('link',{name:'Skip to main content',exact:true});
  const restingSkip=await skip.boundingBox();assert.ok(restingSkip.y+restingSkip.height<0,'skip link does not cover the resting homepage');
  await page.keyboard.press('Tab');
  assert.equal(await skip.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'first Tab reaches the visible skip link');
  const focusedSkip=await skip.boundingBox(),viewport=page.viewportSize();
  assert.ok(focusedSkip.y>=0&&focusedSkip.x>=0&&focusedSkip.x+focusedSkip.width<=viewport.width&&focusedSkip.y+focusedSkip.height<=viewport.height&&focusedSkip.height>=44,'focused skip link fits within the viewport');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'top','skip activation moves focus to main');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.closest('main')?.id),'top','next Tab continues inside main and bypasses header navigation');
  const usedSkip=await skip.boundingBox();assert.ok(usedSkip.y+usedSkip.height<0,'skip link retreats after use');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
  console.log((mobile?'Mobile viewport':'Desktop')+' homepage native Tab/Enter skip navigation, focus visibility and intro modal containment passed.');
  for(const scene of [0,1]){
    await page.goto(base+'/index.html?intro=1');
    await page.locator('#ea-opening-skip').waitFor({state:'visible'});
    if(scene===1){await page.keyboard.press('Enter');assert.match(await page.locator('#ea-opening-instructions').textContent(),/02 \/ 02/);}
    await page.keyboard.press('Escape');
    await page.locator('#ea-opening').waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>document.activeElement.id),'top','Escape continues at main from either intro scene');
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('evidence-atlas-intro-seen-2026-v1')),'1','Escape remembers dismissal');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.closest('main')?.id),'top','Tab after Escape continues inside main');
  }
  await page.goto(base+'/index.html');
  assert.equal(await page.locator('#ea-opening').isVisible(),false,'Escape dismissal survives returning without the forced-intro URL');
  await page.locator('#media-status').filter({hasText:'3 indexed reports'}).waitFor();
  console.log((mobile?'Mobile viewport':'Desktop')+' intro Escape focus recovery from both scenes and returning-session dismissal passed.');
  const moreNav=page.locator('.nav-more'),moreSummary=moreNav.locator('summary');
  assert.equal(await moreNav.evaluate(el=>el.open),false);
  await moreSummary.focus();await page.keyboard.press('Enter');
  assert.equal(await moreNav.evaluate(el=>el.open),true);
  await page.keyboard.press('Tab');
  assert.equal(await moreNav.locator('a').first().evaluate(el=>el===document.activeElement),true,'native Tab enters secondary navigation');
  await page.keyboard.press('ArrowDown');assert.equal(await moreNav.evaluate(el=>el.open),true,'ordinary keys leave navigation open');
  await page.keyboard.press('Escape');
  assert.equal(await moreNav.evaluate(el=>el.open),false);
  assert.equal(await moreSummary.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'Escape returns visible keyboard focus to More');
  assert.equal(await moreNav.locator('a').first().isVisible(),false);
  await page.keyboard.press('Enter');await page.keyboard.press('Escape');
  assert.equal(await moreNav.evaluate(el=>el.open),false,'Escape also closes from the summary');
  if(mobile)await moreSummary.tap();else await page.keyboard.press('Space');
  assert.equal(await moreNav.evaluate(el=>el.open),true,'native Space/tap can reopen navigation');
  await page.locator('#media-query').focus();await page.keyboard.press('Escape');
  assert.equal(await moreNav.evaluate(el=>el.open),false,'moving focus outside More closes it; outside Escape leaves it closed');
  assert.equal(await page.locator('#media-query').evaluate(el=>el===document.activeElement),true,'outside focus is preserved');
  for(const backwards of [false,true]){
    await moreSummary.focus();await page.keyboard.press('Space');
    await moreNav.locator('a').first().waitFor({state:'visible'}); // Wait for the native key activation before reading disclosure state.
    assert.equal(await moreNav.evaluate(el=>el.open),true,'native summary toggling remains available');
    if(backwards){
      await page.keyboard.press('Shift+Tab');
      assert.equal(await page.locator('.nav-pair a').last().evaluate(el=>el===document.activeElement),true,'backward exit reaches Soul Forge');
    }else{
      await moreNav.locator('a').last().focus();await page.keyboard.press('Tab');
      assert.equal(await page.locator('#earth').evaluate(el=>el===document.activeElement),true,'forward exit reaches the globe without focus interception');
    }
    assert.equal(await moreNav.evaluate(el=>el.open),false,'either Tab direction collapses More after leaving');
    assert.equal(await moreNav.locator('a').first().isVisible(),false);
  }
  await moreSummary.focus();await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');await page.keyboard.press('Tab');
  assert.equal(await moreNav.evaluate(el=>el.open),true,'moving between disclosure links keeps them available');
  if(mobile)await page.locator('#media-query').tap();else await page.locator('#media-query').click();
  assert.equal(await moreNav.evaluate(el=>el.open),false,'outside pointer focus also closes More');
  assert.equal(await page.locator('#media-query').evaluate(el=>el===document.activeElement),true,'outside pointer focus remains at its destination');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
  console.log((mobile?'Mobile viewport':'Desktop')+' More navigation native toggle, scoped Escape, forward/backward Tab exit, internal traversal and outside-pointer focus passed.');
  const newsHeading=page.locator('h2#daily-media-title'),newsLink=moreNav.getByRole('link',{name:'News Pulse',exact:true});
  const restingHeaderHeight=(await page.locator('.top').boundingBox()).height,newsNavigationRequests=feedRequests;
  await moreSummary.focus();await page.keyboard.press('Enter');
  if(mobile)await newsLink.tap();else await newsLink.press('Enter');
  await page.waitForURL(url=>url.hash==='#daily-media-title');
  assert.equal(await newsHeading.evaluate(el=>el===document.activeElement),true,'News Pulse arrives at its named heading');
  assert.equal(await newsHeading.getAttribute('tabindex'),'-1','heading does not add a regular Tab stop');
  if(!mobile)assert.equal(await newsHeading.evaluate(el=>el.matches(':focus-visible')&&getComputedStyle(el).outlineStyle==='solid'),true,'keyboard arrival uses the existing tracker focus outline');
  assert.equal(await moreNav.evaluate(el=>el.open),false,'News Pulse arrival collapses More');
  assert.equal((await page.locator('.top').boundingBox()).height,restingHeaderHeight,'new destination preserves collapsed header height');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#media-query').evaluate(el=>el===document.activeElement),true,'next Tab reaches story search');
  assert.equal(feedRequests,newsNavigationRequests,'same-page news navigation does not reload the export');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
  await moreSummary.focus();
  console.log((mobile?'Mobile touch':'Desktop keyboard')+' News Pulse navigation, heading focus, search continuation and compact header passed.');
  const mysteryHeading=page.locator('h2#mystery-atlas-title'),mysteryLink=moreNav.getByRole('link',{name:'Mystery Atlas',exact:true});
  await moreSummary.focus();await page.keyboard.press('Enter');
  if(mobile)await mysteryLink.tap();else await mysteryLink.press('Enter');
  await page.waitForURL(url=>url.hash==='#mystery-atlas-title');
  assert.equal(await mysteryHeading.evaluate(el=>el===document.activeElement),true,'Mystery Atlas arrives at its named heading');
  assert.equal(await mysteryHeading.getAttribute('tabindex'),'-1','Mystery Atlas heading does not add a regular Tab stop');
  if(!mobile)assert.equal(await mysteryHeading.evaluate(el=>el.matches(':focus-visible')&&getComputedStyle(el).outlineStyle==='solid'),true,'keyboard arrival has a visible heading outline');
  assert.equal(await moreNav.evaluate(el=>el.open),false,'Mystery Atlas arrival collapses More');
  assert.equal(await page.locator('section#mystery-atlas').count(),1,'existing section fragment remains available');
  assert.equal((await page.locator('.top').boundingBox()).height,restingHeaderHeight,'Mystery Atlas destination preserves collapsed header height');
  await page.keyboard.press('Tab');
  assert.equal(await page.getByRole('link',{name:'Open the Mystery Atlas workspace',exact:true}).evaluate(el=>el===document.activeElement),true,'next Tab reaches the Mystery Atlas workspace');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
  await moreSummary.focus();
  console.log((mobile?'Mobile touch':'Desktop keyboard')+' Mystery Atlas navigation, heading focus, workspace continuation and compact header passed.');
  const exploreHeading=page.locator('h2#explore'),firstPath=page.locator('.pathways a').first();
  for(const [index,entry] of [page.locator('.globe-cta'),moreNav.locator('a[href="#explore"]')].entries()){
    if(index===1){await moreSummary.focus();await page.keyboard.press('Enter');}
    if(mobile)await entry.tap();else{await entry.focus();await page.keyboard.press('Enter');}
    await page.waitForURL(url=>url.hash==='#explore');
    assert.equal(new URL(page.url()).hash,'#explore');
    assert.equal(await exploreHeading.evaluate(el=>el===document.activeElement),true,'Explore entry focuses its concise destination heading');
    assert.equal(await exploreHeading.getAttribute('tabindex'),'-1','destination does not add a regular Tab stop');
    if(!mobile)assert.equal(await exploreHeading.evaluate(el=>el.matches(':focus-visible')&&getComputedStyle(el).outlineStyle==='solid'),true,'keyboard destination is visibly outlined');
    await page.keyboard.press('Tab');
    assert.equal(await firstPath.evaluate(el=>el===document.activeElement),true,'next Tab reaches Case Files');
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('.pathways a').nth(1).evaluate(el=>el===document.activeElement),true,'Tab continues through pathways');
  }
  assert.equal(await moreNav.evaluate(el=>el.open),false,'Explore destination focus also collapses More');
  await moreSummary.focus(); // Restore the header starting position for independent magazine navigation checks.
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
  console.log((mobile?'Mobile touch':'Desktop keyboard')+' Ready/More Explore heading focus and next-Tab pathway continuation passed.');
  const magazineNav=page.getByRole('navigation',{name:'Magazine sections',exact:true});
  for(const [label,id,nextLink] of [
    ['Cover story','magazine-cover','.edition-cover a'],
    ['Top stories','magazine-news','section[aria-labelledby="magazine-news"] a'],
    ['Investigations','magazine-investigations','section[aria-labelledby="magazine-investigations"] a'],
    ['Corrections','magazine-corrections','.magazine-foot a']
  ]){
    const entry=magazineNav.getByRole('link',{name:label,exact:true}),heading=page.locator('h3#'+id);
    if(mobile)await entry.tap();else{await entry.focus();await page.keyboard.press('Enter');}
    await page.waitForURL(url=>url.hash==='#'+id);
    assert.equal(new URL(page.url()).hash,'#'+id);
    assert.equal(await heading.evaluate(el=>el===document.activeElement),true,'magazine section navigation focuses its heading');
    assert.equal(await heading.getAttribute('tabindex'),'-1','headings do not add regular Tab stops');
    if(!mobile)assert.equal(await heading.evaluate(el=>{const s=getComputedStyle(el);return el.matches(':focus-visible')&&s.outlineStyle==='solid'&&s.outlineColor===s.color;}),true,'focus outline follows the magazine ink color');
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(nextLink).first().evaluate(el=>el===document.activeElement),true,'Tab continues at the next source or section link');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
  }
  console.log((mobile?'Mobile touch':'Desktop keyboard')+' all four magazine section heading destinations, focus visibility and next-link Tab continuation passed.');
  const editionQuery=page.getByRole('searchbox',{name:'Search this issue’s news and investigations',exact:true});
  const editionReset=page.getByRole('button',{name:'Show all issue stories',exact:true});
  const editionStories=page.locator('[data-edition-story]'),editionStatus=page.locator('#edition-results');
  const issueStoryCount=await editionStories.count(),editionFeedRequests=feedRequests;
  assert.equal(await editionReset.isVisible(),false,'recovery does not crowd the unfiltered magazine');
  await editionQuery.fill('housing');
  assert.equal(await editionStatus.textContent(),'1 matching story');
  assert.equal(await page.locator('[data-edition-story]:visible').count(),1);
  assert.equal(await editionReset.isVisible(),false,'matching results do not show empty-state recovery');
  await editionQuery.fill('unmatched-library-113');
  assert.equal(await page.locator('[data-edition-story]:visible').count(),0);
  assert.equal(await editionQuery.evaluate(el=>el===document.activeElement),true,'filtering does not move focus');
  assert.equal(await editionStatus.textContent(),'0 matching stories in this issue. Try fewer words or show all issue stories.');
  assert.equal(await editionStatus.getAttribute('role'),'status');
  assert.equal(await editionStatus.getAttribute('aria-atomic'),'true');
  const editionResetBox=await editionReset.boundingBox();
  assert.ok(editionResetBox.height>=44&&editionResetBox.width>=44,'recovery offers a usable touch target');
  if(mobile)await editionReset.tap();else{
    await page.keyboard.press('Tab');
    assert.equal(await editionReset.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'next Tab reaches visible recovery');
    await page.keyboard.press('Enter');
  }
  assert.equal(await editionQuery.inputValue(),'');
  assert.equal(await editionQuery.evaluate(el=>el===document.activeElement),true,'recovery returns focus before hiding its button');
  assert.equal(await page.locator('[data-edition-story]:visible').count(),issueStoryCount,'recovery restores every indexed issue story');
  assert.equal(await editionStatus.textContent(),`Showing all ${issueStoryCount} issue stories.`);
  assert.equal(await editionReset.isVisible(),false);
  assert.equal(feedRequests,editionFeedRequests,'magazine recovery uses the local issue without refetching the news feed');
  await editionQuery.fill('housing');await editionQuery.fill('');
  assert.equal(await page.locator('[data-edition-story]:visible').count(),issueStoryCount,'ordinary query clearing also restores the issue');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
  console.log((mobile?'Mobile touch':'Desktop keyboard')+' magazine no-match recovery, local story restoration, status, 44px target and search focus passed.');
  const newsQuery=page.locator('#media-query'),jumpResults=page.getByRole('link',{name:'Jump to news results',exact:true});
  await newsQuery.fill('');await newsQuery.press('Enter');
  if(await page.locator('#media-results-panel').evaluate(el=>el.open))await page.locator('#media-results-title').click();
  await newsQuery.focus();await page.keyboard.press('Tab');await page.keyboard.press('Tab');await page.keyboard.press('Tab');
  assert.equal(await jumpResults.evaluate(el=>el===document.activeElement),true,'native Tab reaches the results shortcut before filters');
  const jumpBox=await jumpResults.boundingBox();
  assert.ok(jumpBox&&jumpBox.height>=44&&jumpBox.x>=0&&jumpBox.y>=0&&jumpBox.x+jumpBox.width<=page.viewportSize().width,'focused shortcut is visible and fits the viewport');
  assert.equal(await jumpResults.evaluate(el=>getComputedStyle(el).color),await page.getByRole('link',{name:'Skip to main content',exact:true}).evaluate(el=>getComputedStyle(el).color),'shortcut keeps the existing dark text on mint background');
  if(mobile)await jumpResults.tap();else await page.keyboard.press('Enter');
  await page.waitForURL(url=>url.hash==='#media-results-title');
  await page.waitForFunction(()=>document.activeElement?.id==='media-results-title');
  assert.equal(await page.locator('#media-results-panel').evaluate(el=>el.open),true,'shortcut opens a collapsed results disclosure');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#media-results article').first().getByRole('link',{name:/^Original article/}).evaluate(el=>el===document.activeElement),true,'next Tab reaches the original publication for the first result');
  assert.equal(await newsQuery.inputValue(),'');
  console.log((mobile?'Mobile viewport':'Desktop keyboard')+' focused results shortcut, native destination focus and next-source continuation passed.');
  const filterResults=page.locator('#media-results-panel');
  for(const [selector,value] of [['#media-country','Fixture country'],['#media-language','es'],['#media-outlet','Fixture outlet B']]){
    await page.locator('#media-clear').click();
    if(await filterResults.evaluate(el=>el.open))await filterResults.locator('summary').click();
    const control=page.locator(selector);await control.focus();await control.selectOption(value);
    assert.equal(await filterResults.evaluate(el=>el.open),true,'changing a story filter reveals the result panel');
    assert.equal(await control.evaluate(el=>el===document.activeElement),true,'filter update preserves focus for continued selection');
    assert.equal(await page.locator('#media-results article').first().isVisible(),true,'matching stories are visible without another disclosure action');
  }
  await page.locator('#media-query').fill('no-matching-fixture-story');await page.locator('#media-query').press('Enter');
  await filterResults.locator('summary').click();
  await page.locator('#media-country').selectOption('Fixture country');
  assert.equal(await page.getByRole('button',{name:'Browse all indexed stories',exact:true}).isVisible(),true,'filtered no-match recovery is visible');
  assert.equal(await page.locator('#media-query').inputValue(),'no-matching-fixture-story','filter reveal preserves the submitted query');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
  await page.locator('#media-clear').click();
  console.log((mobile?'Mobile viewport':'Desktop keyboard')+' filter result reveal, visible no-match recovery and selection-focus preservation passed.');
  assert.deepEqual(await page.locator('#media-language option').allTextContents(),['All languages','English (en)','Spanish (es)']);
  await page.getByRole('combobox',{name:'Language',exact:true}).selectOption({label:'Spanish (es)'});
  assert.equal(await page.locator('#media-language').inputValue(),'es');
  await page.locator('#media-status').filter({hasText:'1 indexed reports'}).waitFor();
  await page.locator('#media-refresh').click();await page.locator('#media-status').filter({hasText:'1 indexed reports'}).waitFor();
  assert.equal(await page.locator('#media-language option:checked').textContent(),'Spanish (es)','readable selection survives refresh');
  await page.locator('#media-country').selectOption('Fixture country');await page.locator('#media-outlet').selectOption('Fixture outlet B');
  replacementFeed=true;await page.locator('#media-refresh').click();await page.locator('#media-status').filter({hasText:'0 indexed reports'}).waitFor();
  const retained=[['#media-country','Fixture country','Fixture country'],['#media-language','es','Spanish (es)'],['#media-outlet','Fixture outlet B','Fixture outlet B']];
  for(const [selector,value,label] of retained){assert.equal(await page.locator(selector).inputValue(),value);assert.equal(await page.locator(selector+' option:checked').textContent(),label+' — not in current feed');}
  assert.equal(await page.locator('#media-results article').count(),0,'refresh does not broaden missing selections to all reports');
  replacementFeed=false;await page.locator('#media-refresh').click();await page.locator('#media-status').filter({hasText:'1 indexed reports'}).waitFor();
  for(const [selector,value,label] of retained){assert.equal(await page.locator(selector).inputValue(),value);assert.equal(await page.locator(selector+' option:checked').textContent(),label,'returning feed values regain their normal labels');}
  replacementFeed=true;await page.locator('#media-refresh').click();await page.locator('#media-status').filter({hasText:'0 indexed reports'}).waitFor();
  await page.locator('#media-clear').click();await page.locator('#media-status').filter({hasText:'1 indexed reports'}).waitFor();
  for(const [selector] of retained)assert.equal(await page.locator(selector).inputValue(),'','Clear explicitly resets retained missing values');
  replacementFeed=false;await page.locator('#media-refresh').click();await page.locator('#media-status').filter({hasText:'3 indexed reports'}).waitFor();
  console.log((mobile?'Mobile viewport':'Desktop')+' missing country/language/outlet selections persist, regain normal labels on return and clear explicitly.');
  await page.locator('#media-clear').click();await page.locator('#media-status').filter({hasText:'3 indexed reports'}).waitFor();
  assert.match(await page.locator('#media-status').textContent(),/Feed freshness: Checked in latest briefing window/);
  const checkCoverage=async()=>{
    assert.equal(await page.locator('#media-coverage').textContent(),feed.coverage_note);
    assert.equal(await page.locator('#media-coverage').isVisible(),true);
    assert.equal(await page.locator('#media-status').getAttribute('role'),'status');
    assert.equal(await page.locator('#media-status').getAttribute('aria-atomic'),'true');
    assert.equal((await page.locator('#media-status').textContent()).includes(feed.coverage_note),false);
    assert.equal(await page.locator('#media-coverage').evaluate(el=>el.parentElement.previousElementSibling.id==='media-status'&&!el.closest('[role=status],[aria-live]')),true);
    assert.equal(await page.locator('#media-coverage img').count(),0);
    const {nodes}=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
    const note=nodes.find(n=>!n.ignored&&n.role?.value==='StaticText'&&n.name?.value===feed.coverage_note);assert.ok(note,'coverage retained in native reading order');
    const byId=new Map(nodes.map(n=>[n.nodeId,n]));for(let n=note;n;n=byId.get(n.parentId))assert.equal(n.properties?.some(p=>p.name==='live'&&p.value?.value==='polite')||false,false,'coverage is outside polite live ancestors');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
  };
  for(const disclosureSummary of await page.locator('.daily-media summary').all()){
    const box=await disclosureSummary.boundingBox();
    assert.ok(box&&box.height>=(mobile?44:36)&&box.width>=44,'visible disclosure targets meet the viewport minimum');
    const wasOpen=await disclosureSummary.evaluate(el=>el.parentElement.open);
    if(mobile)await disclosureSummary.tap();else await disclosureSummary.press('Enter');
    await page.waitForFunction(({label,open})=>[...document.querySelectorAll('.daily-media summary')].some(el=>el.textContent===label&&el.parentElement.open===open),{label:await disclosureSummary.textContent(),open:!wasOpen});
    if(mobile)await disclosureSummary.tap();else await disclosureSummary.press('Space');
    await page.waitForFunction(({label,open})=>[...document.querySelectorAll('.daily-media summary')].some(el=>el.textContent===label&&el.parentElement.open===open),{label:await disclosureSummary.textContent(),open:wasOpen});
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false,'disclosure targets fit the viewport');
  console.log((mobile?'Mobile touch':'Desktop keyboard')+' news disclosure target sizes, native toggle activation and state restoration passed.');
  const disclosure=page.locator('#media-coverage-details'),summary=disclosure.locator('summary');
  assert.equal(await summary.textContent(),'About this news feed');
  assert.equal(await disclosure.evaluate(el=>el.open),false,'methodology starts collapsed');
  assert.equal(await page.locator('#media-coverage').isVisible(),false);
  const collapsedHeight=(await disclosure.boundingBox()).height;
  if(mobile)await summary.tap();else{
    await page.locator('#media-refresh').focus();await page.keyboard.press('Tab');
    assert.equal(await summary.evaluate(el=>el===document.activeElement),true,'native Tab reaches disclosure');
    await page.keyboard.press('Enter');
  }
  assert.equal(await disclosure.evaluate(el=>el.open),true);
  await checkCoverage();
  assert.ok((await disclosure.boundingBox()).height>collapsedHeight,'opening reveals the complete explanation');
  const expandedAX=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
  assert.ok(expandedAX.nodes.some(n=>!n.ignored&&n.name?.value==='About this news feed'&&n.properties?.some(p=>p.name==='expanded'&&p.value?.value===true)),'native expanded state exposed');
  if(mobile)await summary.tap();else await page.keyboard.press('Space');
  assert.equal(await disclosure.evaluate(el=>el.open),false);assert.equal(await page.locator('#media-coverage').isVisible(),false);
  if(mobile)await summary.tap();else await page.keyboard.press('Enter');
  await checkCoverage();
  assert.equal(await page.locator('[data-tone="positive"] strong').textContent(),'1');
  assert.equal(await page.locator('[data-tone="negative"] strong').textContent(),'1');
  assert.equal(await page.locator('[data-tone="neutral"] strong').textContent(),'1');
  assert.equal(await page.locator('#media-map-mode').inputValue(),'publisher');
  assert.equal(await page.locator('#earth').evaluate(e=>getComputedStyle(e).touchAction),'pan-y');
  assert.equal(await page.locator('#media-results').getByText('Private fixture never visible').count(),0);
  await page.locator('#media-location-list summary').click();
  await page.locator('#media-outlet').selectOption('Fixture outlet B');
  const singleCluster=page.locator('#media-clusters button');
  assert.equal(await singleCluster.textContent(),'Inspect reporting: Synthetic fixture point · 1 indexed report · negative: 1');
  if(mobile)await singleCluster.tap();else await singleCluster.press('Enter');
  assert.equal(await page.locator('#media-detail article').count(),1,'single-report cluster opens only its indexed story');
  assert.equal(await page.locator('#media-detail').getByRole('heading',{level:3,name:'Reporting cluster · Synthetic fixture point · negative: 1',exact:true}).count(),1,'single-report preview keeps the mapped place in its heading');
  await page.getByRole('button',{name:'Close story details',exact:true}).last().click();
  assert.equal(await singleCluster.evaluate(el=>el===document.activeElement),true,'single-report dismissal restores the named cluster control');
  await page.locator('#media-outlet').selectOption('');
  const cluster=page.locator('#media-clusters button');assert.equal(await cluster.count(),1);
  const clusterName='Inspect reporting: Synthetic fixture point · 2 indexed reports · positive: 1 · negative: 1';
  assert.equal(await cluster.textContent(),clusterName,'label states the action, place, indexed count and tones');
  const clusterAX=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
  assert.ok(clusterAX.nodes.some(n=>!n.ignored&&n.role?.value==='button'&&n.name?.value===clusterName),'native button exposes the same descriptive label');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false,'long cluster labels wrap within the viewport');
  console.log((mobile?'Mobile touch':'Desktop keyboard')+' cluster action labels, singular/plural indexed counts, accessible name and responsive fit passed.');

  if(mobile)await cluster.tap();else{await cluster.focus();await page.keyboard.press('Enter');}
  await page.locator('#media-detail').filter({hasText:'Reporting cluster'}).waitFor();
  const clusterHeading='Reporting cluster · Synthetic fixture point · positive: 1 · negative: 1';
  assert.equal(await page.locator('#media-detail').getByRole('heading',{level:3,name:clusterHeading,exact:true}).count(),1,'multi-report preview retains its common mapped place and tones');
  const previewHeadingAX=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
  assert.ok(previewHeadingAX.nodes.some(n=>!n.ignored&&n.role?.value==='heading'&&n.name?.value===clusterHeading),'preview place is exposed through the native heading');
  assert.ok(previewHeadingAX.nodes.some(n=>!n.ignored&&n.role?.value==='region'&&n.name?.value===clusterHeading),'multi-report preview region uses its visible cluster heading');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false,'mapped preview heading fits the viewport');
  console.log((mobile?'Mobile touch':'Desktop keyboard')+' mapped preview place heading, accessibility tree and responsive fit passed.');
  assert.match(await page.locator('#media-detail').textContent(),/positive: 1 · negative: 1/);
  for(const target of ['#media-results','#media-detail']){
    const published=page.locator(target+' article time').first();
    assert.equal(await published.getAttribute('datetime'),feed.reports[0].published_at,'exact source timestamp is retained in semantic time markup');
    assert.equal(await published.getAttribute('title'),'Source date: '+feed.reports[0].published_at);
    assert.match(await published.textContent(),/^Published: [A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2} [AP]M Pacific$/);
  }
  console.log((mobile?'Mobile viewport':'Desktop')+' readable publication dates and original timestamp markup passed.');
  const checkedTime=page.locator('#media-status time');
  assert.equal(await checkedTime.getAttribute('datetime'),feed.checked_at,'feed check retains exact export timestamp');
  assert.equal(await checkedTime.getAttribute('title'),'Export timestamp: '+feed.checked_at);
  const checkedLabel=new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Los_Angeles'}).format(new Date(feed.checked_at))+' Pacific';
  assert.equal(await checkedTime.textContent(),checkedLabel,'feed check uses the same Pacific zone as daily scope');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false,'readable feed check fits the viewport');
  console.log((mobile?'Mobile viewport':'Desktop')+' readable feed-check time, exact export timestamp and responsive fit passed.');

  assert.equal(await page.locator('#media-detail a').filter({hasText:'Original article'}).count(),2);
  assert.equal(await page.locator('#media-detail').getByText('By Synthetic <author> & credit',{exact:true}).count(),1);
  assert.equal(await page.locator('#media-detail').getByText('Author not supplied by index',{exact:true}).count(),1);
  assert.equal(await page.locator('#media-detail a').filter({hasText:'Attribution / content-use source'}).count(),2);
  assert.equal(await page.locator('#media-results article').getByText('By Synthetic <author> & credit',{exact:true}).count(),1);
  assert.equal(await page.locator('#media-results a').filter({hasText:'Attribution / content-use source'}).count(),3);
  assert.equal(await page.locator('#media-detail a').filter({hasText:'Inspect publication date/time source'}).getAttribute('href'),fixtureURL+'/rss?edition=local#entry');
  assert.match(await page.locator('#media-detail').textContent(),/Separate publication date\/time citation not supplied/);
  const articleLabel='Original article — Fixture outlet A · example.invalid (new tab)';
  const articleName=articleLabel+' — Synthetic water story a';
  assert.equal(await page.locator('#media-detail').getByRole('link',{name:articleName,exact:true}).count(),1,'preview retains purpose/outlet and exposes the destination host');
  assert.deepEqual(await page.locator('#media-results a').filter({hasText:articleLabel}).evaluateAll(els=>els.map(el=>el.getAttribute('href'))),['a','c'].map(id=>fixtureURL+'/'+id),'same-outlet results retain their labels and distinct destinations');
  const rightsName='Attribution / content-use source · rights.documentation.public-source.example.invalid (new tab)';
  assert.equal(await page.locator('#media-detail').getByRole('link',{name:rightsName,exact:true}).count(),2,'attribution host comes from its own URL, not article host or outlet');
  assert.equal(await page.locator('#media-detail').getByRole('link',{name:'Inspect publication date/time source · example.invalid (new tab)',exact:true}).getAttribute('href'),fixtureURL+'/rss?edition=local#entry','full query/fragment retained in destination');
  for(const anchor of await page.locator('#media-detail a').all()){
    const label=await anchor.textContent();
    assert.equal(label.includes('ref=fixture'),false,'label does not echo URL queries');
    assert.equal(await anchor.getAttribute('target'),'_blank');assert.equal(await anchor.getAttribute('rel'),'noopener noreferrer');
  }
  const sourceAX=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
  assert.ok(sourceAX.nodes.some(n=>!n.ignored&&n.role?.value==='link'&&n.name?.value===rightsName),'native accessible name includes purpose and host');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false,'long source hostname fits the viewport');
  console.log((mobile?'Mobile viewport':'Desktop')+' source purpose/outlet/host labels, accessible names, URL preservation and long-host fit passed.');
  const sourceResults=page.locator('#media-results-panel');
  const sourceResultsWasOpen=await sourceResults.evaluate(el=>el.open);
  if(!sourceResultsWasOpen)await sourceResults.locator('summary').click();
  for(const id of ['a','c']){
    const name=articleLabel+' — Synthetic water story '+id;
    const storyLink=sourceResults.getByRole('link',{name,exact:true});
    assert.equal(await storyLink.getAttribute('href'),fixtureURL+'/'+id,'same-outlet sources can be selected by story headline');
  }
  const correctionURL=fixtureURL+'/correction?edition=local#notice',correctionName='Correction source — Fixture outlet A · example.invalid (new tab) — Synthetic water story a';
  for(const target of ['#media-results','#media-detail']){
    const corrections=page.locator(target).getByRole('link',{name:correctionName,exact:true});
    assert.equal(await corrections.count(),1,'only the indexed correction is exposed in results and preview');
    assert.equal(await corrections.getAttribute('href'),correctionURL,'correction query and fragment remain intact');
    await page.locator(target).getByRole('link',{name:articleName,exact:true}).focus();
    await page.keyboard.press('Tab');
    assert.equal(await corrections.evaluate(el=>el===document.activeElement),true,'Tab from the corrected original reaches its named correction');
  }
  await context.route(fixtureURL+'/correction?edition=local',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Test correction</title><h1>Synthetic correction destination</h1>'}));
  const correctionPagePromise=context.waitForEvent('page');
  const correctionLink=page.locator('#media-results').getByRole('link',{name:correctionName,exact:true});
  if(mobile)await correctionLink.tap();else await correctionLink.press('Enter');
  const correctionPage=await correctionPagePromise;
  await correctionPage.getByRole('heading',{name:'Synthetic correction destination',exact:true}).waitFor();
  assert.equal(correctionPage.url(),correctionURL);
  assert.equal(await correctionPage.evaluate(()=>window.opener===null),true);
  assert.equal(await correctionPage.evaluate(()=>document.referrer),'');
  await correctionPage.close();await context.unroute(fixtureURL+'/correction?edition=local');
  assert.equal(await page.locator('#media-detail').isVisible(),true,'correction navigation retains the open preview');
  console.log((mobile?'Mobile touch':'Desktop keyboard')+' correction source visibility, exact URL activation and separate-tab protections passed.');

  for(const sourceLink of await page.locator('#media-results article a,#media-detail article a').all()){
    const box=await sourceLink.boundingBox();
    assert.ok(box&&box.height>=(mobile?44:32),'source link retains the expected target height');
    if(mobile)assert.ok(box.width>=44,'mobile source link has at least a 44px target width');
  }
  const sourceDestination=fixtureURL+'/a';
  await context.route(sourceDestination,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Test source</title><h1>Synthetic source destination</h1>'}));
  const sourcePagePromise=context.waitForEvent('page');
  const originalLink=page.locator('#media-detail').getByRole('link',{name:articleName,exact:true});
  if(mobile)await originalLink.tap();else await originalLink.press('Enter');
  const sourcePage=await sourcePagePromise;
  await sourcePage.getByRole('heading',{name:'Synthetic source destination',exact:true}).waitFor();
  assert.equal(sourcePage.url(),sourceDestination,'source activation opens the indexed destination');
  assert.equal(await sourcePage.evaluate(()=>window.opener===null),true,'new source tab cannot access its opener');
  assert.equal(await sourcePage.evaluate(()=>document.referrer),'','source navigation omits the referring page');
  await sourcePage.close();await context.unroute(sourceDestination);
  assert.equal(await page.locator('#media-detail').isVisible(),true,'source navigation keeps the inline preview available');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
  console.log((mobile?'Mobile touch':'Desktop keyboard')+' source target sizes, original-link activation, separate tab and opener/referrer protection passed.');
  if(!sourceResultsWasOpen)await sourceResults.locator('summary').click();

 // Restore the disclosure state for independent preview checks.

  const closePreview=async()=>{const close=page.getByRole('button',{name:'Close story details',exact:true}).last();if(mobile)await close.tap();else{await close.focus();await page.keyboard.press('Enter');}};
  const preview=page.locator('#media-detail'),topClose=preview.getByRole('button',{name:'Close story details',exact:true}).first();
  assert.equal(await preview.getByRole('button',{name:'Close story details',exact:true}).count(),2,'long previews keep a close control at each end');
  await preview.focus();await page.keyboard.press('Tab');
  assert.equal(await topClose.evaluate(el=>el===document.activeElement),true,'first Tab reaches the preview exit before source links');
  if(!mobile)assert.equal(await topClose.evaluate(el=>el.matches(':focus-visible')),true);
  await page.keyboard.press('Tab');
  const firstOriginal=preview.locator('article').first().getByRole('link',{name:/^Original article/});
  assert.equal(await firstOriginal.evaluate(el=>el===document.activeElement),true,'first source after Close is the original publication');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await topClose.evaluate(el=>el===document.activeElement),true,'reverse navigation returns to Close');
  console.log((mobile?'Mobile viewport':'Desktop')+' original publication first in results and preview keyboard order passed.');
  if(mobile)await topClose.tap();else await page.keyboard.press('Enter');
  assert.equal(await preview.isVisible(),false);
  assert.equal(await cluster.evaluate(el=>el===document.activeElement),true,'top close returns to cluster trigger');
  if(mobile)await cluster.tap();else await cluster.press('Enter');
  await preview.waitFor({state:'visible'});
  console.log((mobile?'Mobile touch':'Desktop keyboard')+' top preview Close, first-Tab access and cluster return focus passed.');
  await closePreview();
  assert.equal(await cluster.evaluate(el=>el===document.activeElement),true,'cluster preview returns to its invoking button');
  if(!mobile)assert.equal(await cluster.evaluate(el=>el.matches(':focus-visible')),true);
  if(!await page.locator('#media-results-panel').evaluate(el=>el.open))await page.locator('#media-results-panel summary').click();
  const storyActions=page.locator('#media-results article button');
  assert.deepEqual(await storyActions.allTextContents(),Array(3).fill('Read story details'));
  const names=await storyActions.evaluateAll(els=>els.map(el=>el.getAttribute('aria-label')));
  assert.deepEqual(names,['a','b','c'].map(id=>{const r=feed.reports.find(r=>r.id===id);return 'Read story details: '+r.headline_original+' — '+r.outlet;}));
  const actionsAX=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
  for(const name of names)assert.ok(actionsAX.nodes.some(n=>!n.ignored&&n.role?.value==='button'&&n.name?.value===name),'native button exposes headline and outlet');
  for(const index of [0,2]){
    const action=page.getByRole('button',{name:names[index],exact:true});
    if(mobile)await action.tap();else{await action.focus();await page.keyboard.press('Enter');}
    assert.equal(await page.locator('#media-detail').evaluate(el=>el===document.activeElement),true);
    assert.equal(await page.locator('#media-detail h4').textContent(),feed.reports[index].headline_original);
    const previewName='Selected story '+feed.reports[index].headline_original;
    assert.equal(await page.getByRole('region',{name:previewName,exact:true}).count(),1,'focused story region identifies the displayed headline');
    const storyRegionAX=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
    assert.ok(storyRegionAX.nodes.some(n=>!n.ignored&&n.role?.value==='region'&&n.name?.value===previewName),'native accessibility tree updates the preview region name for each story');
    assert.equal(await page.locator('#media-detail article').count(),1);
    assert.equal(await page.locator('#media-detail a').filter({hasText:'Original article'}).getAttribute('href'),fixtureURL+'/'+feed.reports[index].id);
    if(index===2)assert.match(await page.locator('#media-detail').textContent(),/No sourced location in this map mode; no pin/);
    await page.keyboard.press('Tab');
    assert.equal(await topClose.evaluate(el=>el===document.activeElement),true,'single-story preview also offers its exit on first Tab');
    if(mobile)await topClose.tap();else await page.keyboard.press('Enter');
    assert.equal(await action.evaluate(el=>el===document.activeElement),true,'top close restores the exact story trigger');
    if(mobile)await action.tap();else await action.press('Enter');
    await closePreview();
    assert.equal(await action.getAttribute('aria-expanded'),'false','Close clears the story expanded state');
    assert.equal(await action.evaluate(el=>el===document.activeElement),true,'story preview returns to its exact invoking button');
    assert.equal(await page.locator('#media-detail').isVisible(),false);
    assert.equal(await page.locator('#media-detail').getAttribute('aria-labelledby'),null,'dismissal removes references to cleared preview headings');
    assert.equal(await page.locator('#media-query').inputValue(),'');
    if(!mobile){assert.equal(await action.evaluate(el=>el.matches(':focus-visible')),true);if(index===0){await page.keyboard.press('Tab');assert.equal(await page.locator('#media-results article').nth(1).locator('a').first().evaluate(el=>el===document.activeElement),true,'next Tab continues at next story');}}
  }
  for(const trigger of [storyActions.nth(0),storyActions.nth(2),cluster]){
    assert.equal(await trigger.getAttribute('aria-controls'),'media-detail','trigger identifies its preview panel');
    assert.equal(await trigger.getAttribute('aria-expanded'),'false');
    await trigger.focus();await page.keyboard.press('Enter');
    assert.equal(await trigger.getAttribute('aria-expanded'),'true','opened story or cluster exposes expanded state');
    const expandedAX=await (await context.newCDPSession(page)).send('Accessibility.getFullAXTree');
    const triggerName=await trigger.getAttribute('aria-label')||await trigger.textContent();
    assert.ok(expandedAX.nodes.some(n=>!n.ignored&&n.role?.value==='button'&&n.name?.value===triggerName&&n.properties?.some(p=>p.name==='expanded'&&p.value.value===true)),'native accessibility tree exposes expanded preview trigger');
    await page.keyboard.press('ArrowDown');assert.equal(await page.locator('#media-detail').isVisible(),true,'ordinary keys do not dismiss');
    await page.locator('#media-query').focus();await page.keyboard.press('Escape');
    assert.equal(await page.locator('#media-detail').isVisible(),true,'Escape outside the inline preview leaves it open');
    await page.locator('#media-detail a').first().focus();await page.keyboard.press('Escape');
    assert.equal(await page.locator('#media-detail').isVisible(),false,'Escape from a preview source link dismisses');
    assert.equal(await trigger.getAttribute('aria-expanded'),'false','Escape clears expanded state');
    assert.equal(await trigger.evaluate(el=>el===document.activeElement),true,'Escape restores the exact story or cluster trigger');
    assert.equal(await trigger.evaluate(el=>el.matches(':focus-visible')),true);
  }
  console.log((mobile?'Mobile viewport keyboard':'Desktop keyboard')+' scoped Escape dismissal and exact preview return focus passed.');
  await storyActions.nth(0).press('Enter');await storyActions.nth(2).press('Enter');
  assert.equal(await storyActions.nth(0).getAttribute('aria-expanded'),'false','switching stories clears previous trigger state');
  assert.equal(await storyActions.nth(2).getAttribute('aria-expanded'),'true');
  await closePreview();
  console.log((mobile?'Mobile viewport':'Desktop')+' story/cluster controlled-panel relationship, native expanded state and switching cleanup passed.');
  for(const trigger of [storyActions.nth(0),cluster]){
    for(const key of ['Enter','Space',...(mobile?['tap']:[])]){
      const activate=()=>key==='tap'?trigger.tap():trigger.press(key);
      await activate();
      assert.equal(await preview.isVisible(),true,'preview trigger opens via '+key);
      assert.equal(await trigger.getAttribute('aria-expanded'),'true');
      await activate();
      assert.equal(await preview.isVisible(),false,'same preview trigger collapses via '+key);
      assert.equal(await trigger.getAttribute('aria-expanded'),'false');
      assert.equal(await trigger.evaluate(el=>el===document.activeElement),true,'collapse keeps focus on its trigger');
      assert.equal(await preview.locator('article').count(),0,'collapse clears old story content');
    }
  }
  console.log((mobile?'Mobile touch viewport':'Desktop keyboard')+' story/cluster Enter, Space and tap toggle with stable focus passed.');
  for(const [trigger,section] of [[storyActions.nth(0),'#media-results-panel'],[cluster,'#media-location-list']]){
    const disclosure=page.locator(section),summary=disclosure.locator('summary');
    for(const method of ['button','escape']){
      await trigger.focus();await page.keyboard.press('Enter');
      await summary.focus();await page.keyboard.press('Space');
      assert.equal(await disclosure.evaluate(el=>el.open),false);assert.equal(await trigger.isVisible(),false);
      assert.equal(await page.locator('#media-detail').isVisible(),true,'collapsing origin leaves the inline preview readable');
      if(method==='button')await closePreview();else{await page.locator('#media-detail a').first().focus();await page.keyboard.press('Escape');}
      assert.equal(await page.locator('#media-detail').isVisible(),false);
      assert.equal(await summary.evaluate(el=>el===document.activeElement),true,'dismissal returns to the visible collapsed-section summary');
      assert.equal(await disclosure.evaluate(el=>el.open),false,'dismissal respects the collapsed state');
      if(!mobile)assert.equal(await summary.evaluate(el=>el.matches(':focus-visible')),true);
      await page.keyboard.press('Enter');assert.equal(await disclosure.evaluate(el=>el.open),true,'keyboard can reopen results and continue');
    }
  }
  console.log((mobile?'Mobile viewport':'Desktop')+' collapsed story/cluster origin Close and Escape focus recovery passed.');
  let refreshOffset=0;
  const returnToVisiblePage=async()=>{
    // Exercise the real visibility-return handler after a simulated 16-minute absence.
    await page.evaluate(offset=>{const original=Date.now;try{Date.now=()=>original()+offset;document.dispatchEvent(new Event('visibilitychange'));}finally{Date.now=original;}},refreshOffset+=16*60*1000);
  };
  await summary.focus();
  assert.equal(await disclosure.evaluate(el=>el.open),true,'coverage notes are expanded before refresh');
  const beforeCoverageRefresh=feedRequests;
  let releaseFeed;
  holdFeed=new Promise(resolve=>{releaseFeed=resolve;});
  try{
    await returnToVisiblePage();
    await page.locator('#media-status').filter({hasText:'Loading public reporting feed'}).waitFor();
    assert.equal(await page.locator('#media-coverage').textContent(),'Updating coverage notes…');
    assert.equal(await summary.evaluate(el=>el===document.activeElement&&el.parentElement.open),true,'refresh preserves focus and the expanded notes');
  }finally{releaseFeed();holdFeed=null;}
  await page.locator('#media-status').filter({hasText:'3 indexed reports'}).waitFor();
  assert.equal(feedRequests,beforeCoverageRefresh+1);
  assert.equal(await summary.evaluate(el=>el===document.activeElement&&el.parentElement.open),true,'successful refresh leaves focus in the expanded notes');
  await checkCoverage();
  console.log((mobile?'Mobile viewport':'Desktop')+' coverage disclosure focus stayed in place during background refresh.');
  const searchHasFocus=()=>page.locator('#media-query').evaluate(el=>el===document.activeElement);
  for(const target of [storyActions.nth(0),cluster]){
    await target.focus();const before=feedRequests;await returnToVisiblePage();
    await page.locator('#media-status').filter({hasText:'3 indexed reports'}).waitFor();
    assert.equal(feedRequests,before+1);assert.equal(await searchHasFocus(),true,'refresh recovers focus from replaced news controls');
  }
  await storyActions.nth(0).focus();await page.keyboard.press('Enter');
  await page.locator('#media-detail a').first().focus();await returnToVisiblePage();
  await page.locator('#media-status').filter({hasText:'3 indexed reports'}).waitFor();
  assert.equal(await page.locator('#media-detail').isVisible(),false);assert.equal(await searchHasFocus(),true,'refresh recovers preview-link focus');
  await page.locator('#media-headline-mode').focus();await returnToVisiblePage();
  await page.locator('#media-status').filter({hasText:'3 indexed reports'}).waitFor();
  assert.equal(await page.locator('#media-headline-mode').evaluate(el=>el===document.activeElement),true,'refresh preserves focus outside replaced content');
  await storyActions.nth(2).focus();await page.keyboard.press('Enter');unavailable=true;
  await returnToVisiblePage();await page.locator('#media-status').filter({hasText:'Public reporting feed unavailable'}).waitFor();
  assert.equal(await searchHasFocus(),true,'failed refresh retains a stable focus position');
  assert.equal(await page.locator('#media-status').textContent(),'Public reporting feed unavailable. Use Refresh feed to try again; counts unavailable.','network failure names the available retry control');
  assert.equal(await page.locator('#media-status time').count(),0,'failed feed removes the previous check timestamp');
  assert.deepEqual(await page.locator('.media-tallies strong').allTextContents(),['—','—','—','—','—'],'failed feed keeps every tone count unknown');
  unavailable=false;const retry=page.getByRole('button',{name:'Refresh feed',exact:true});
  if(mobile)await retry.tap();else{await retry.focus();await page.keyboard.press('Enter');}
  await page.locator('#media-status').filter({hasText:'3 indexed reports'}).waitFor();
  assert.equal(await retry.evaluate(el=>el===document.activeElement),true,'successful retry preserves focus on its stable control');
  assert.equal(await page.locator('#media-results article').count(),3,'the named retry control restores validated results');
  console.log((mobile?'Mobile viewport':'Desktop')+' explicit feed-failure instructions, unknown counts and Enter/tap retry recovery passed.');
  console.log((mobile?'Mobile viewport':'Desktop')+' visibility-return refresh focus recovery and outside-focus preservation passed.');
  await page.locator('#media-query').fill('Agua');await page.locator('#media-query').press('Enter');
  await page.locator('#media-status').filter({hasText:'1 indexed reports'}).waitFor();
  await checkCoverage();
  await page.locator('#media-headline-mode').selectOption('translated');
  assert.match(await page.locator('#media-results').textContent(),/Synthetic translation/);
  assert.equal(await page.locator('#media-results button').getAttribute('aria-label'),'Read story details: Water — Fixture outlet B');
  for(const target of ['#media-results','#media-detail']){
    if(target==='#media-detail')await page.locator('#media-results button').press('Enter');
    assert.equal((await page.locator(target).textContent()).includes('Source language: Spanish (es)'),true,'source language remains readable when the displayed headline is translated');
    const original=page.locator(target+' p span[lang]');
    assert.equal(await original.textContent(),'Agua','original headline text is preserved');
    assert.equal(await original.getAttribute('lang'),'es','original text retains the indexed source language');
    assert.equal(await original.evaluate(el=>el.parentElement.textContent),'Original: Agua · Translation: Synthetic translation','visible wording and translation credit remain unchanged');
    assert.equal(await original.evaluate(el=>el.parentElement.closest('[lang]').getAttribute('lang')),'en','English labels and credit retain the page language');
    assert.equal(await page.locator(target+' h4').getAttribute('lang'),'','translated heading retains its existing empty language attribute');
  }
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#media-results button').evaluate(el=>el===document.activeElement),true);
  await page.locator('#media-headline-mode').selectOption('original');
  assert.equal(await page.locator('#media-results h4').getAttribute('lang'),'es');
  assert.equal((await page.locator('#media-results').textContent()).includes('Source language: Spanish (es)'),true,'original headline mode retains the same source-language label');
  assert.equal(await page.locator('#media-results p span[lang]').count(),0,'original mode does not duplicate the original headline');
  await page.locator('#media-headline-mode').selectOption('translated');
  console.log((mobile?'Mobile viewport':'Desktop')+' original-headline language boundaries in translated results/details, unchanged credit and mode switching passed.');
  await page.locator('#media-map-mode').selectOption('event');
  assert.equal(await page.locator('#media-clusters button').count(),0);
  await page.locator('#media-clear').click();
  await page.locator('#media-status').filter({hasText:'3 indexed reports'}).waitFor();
  assert.equal(await page.locator('#media-map-mode').inputValue(),'publisher');
  await page.locator('#media-query').fill('2000-01-01');await page.locator('#media-query').press('Enter');
  await page.locator('#media-status').filter({hasText:'1 publisher-date-only'}).waitFor();
  assert.match(await page.locator('#media-results').textContent(),/Publisher-reported date: 2000-01-01/);
  assert.match(await page.locator('#media-results').textContent(),/not counted in Pacific daily totals/);
  assert.equal(await page.locator('#media-clusters button').count(),0);
  await page.locator('#media-clear').click();
  await page.locator('#media-status').filter({hasText:'3 indexed reports'}).waitFor();
  stale=true;await page.locator('#media-refresh').click();
  await page.locator('#media-status').filter({hasText:'Not checked since latest briefing window'}).waitFor();
  assert.equal(await page.locator('[data-tone="positive"] strong').textContent(),'1');
  stale=false;await page.locator('#media-refresh').click();
  await page.locator('#media-status').filter({hasText:'Checked in latest briefing window'}).waitFor();
  await checkCoverage();
  invalid=true;await summary.focus();await returnToVisiblePage();
  await page.locator('#media-status').filter({hasText:'Public reporting feed unavailable'}).waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'media-refresh','a failed background refresh moves focus to the retry control');
  assert.equal(await page.locator('[data-tone="positive"] strong').textContent(),'—');
  assert.equal(await page.locator('#media-clusters button').count(),0);
  assert.equal(await page.locator('#media-results article').count(),0);
  assert.equal(await page.locator('#media-coverage').isVisible(),false);
  assert.equal(await page.locator('#media-coverage').textContent(),'');
  assert.equal(await page.locator('#media-results').getByText('Private fixture never visible').count(),0);
  invalid=false;await page.locator('#media-refresh').click();
  await page.locator('#media-status').filter({hasText:'3 indexed reports'}).waitFor();
  await checkCoverage();
  unavailable=true;await page.locator('#media-refresh').click();
  await page.locator('#media-status').filter({hasText:'Public reporting feed unavailable'}).waitFor();
  assert.equal(await page.locator('[data-tone="positive"] strong').textContent(),'—');
  assert.equal(await page.locator('#media-clusters button').count(),0);
  assert.equal(await page.locator('#media-coverage').isVisible(),false);
  assert.equal(await page.locator('#media-coverage').textContent(),'');
  unavailable=false;older=true;await page.locator('#media-refresh').click();
  await page.locator('#media-status').filter({hasText:'0 indexed reports'}).waitFor();
  const daySearch=page.getByRole('button',{name:'Search reports dated 2026-12-02'});
  const beforeDaySearch=feedRequests;
  if(mobile)await daySearch.tap();else await daySearch.press('Enter');
  await page.locator('#media-status').filter({hasText:'1 publisher-date-only'}).waitFor();
  assert.equal(await page.locator('#media-query').inputValue(),'2026-12-02');
  assert.equal(await page.locator('#media-results article').count(),1);
  assert.equal(await page.locator('#media-results-panel summary').evaluate(el=>el===document.activeElement),true);
  assert.equal(feedRequests,beforeDaySearch);
  await page.locator('#media-clear').click();
  await daySearch.waitFor();
  console.log((mobile?'Mobile touch':'Desktop keyboard')+' publisher-date search from an empty Pacific day passed.');
  await daySearch.focus();
  const requestsBeforeReturn=feedRequests;
  await returnToVisiblePage();
  await page.locator('#media-status').filter({hasText:'0 indexed reports'}).waitFor();
  assert.equal(feedRequests,requestsBeforeReturn+1);
  assert.equal(await searchHasFocus(),true,'background refresh moves focus from the hidden date shortcut to story search');
  console.log((mobile?'Mobile viewport':'Desktop')+' date shortcut focus recovery after a visibility-return refresh passed.');
  const recover=page.getByRole('button',{name:'Browse all indexed stories',exact:true});
  assert.equal(await recover.isVisible(),true);const requestsBefore=feedRequests;
  if(mobile)await recover.tap();else{await recover.focus();await page.keyboard.press('Enter');}
  await page.locator('#media-status').filter({hasText:'All indexed dates · 4 indexed reports'}).waitFor();
  assert.equal(await recover.count(),0);assert.equal(await page.locator('#media-results article').count(),4);
  assert.equal(await page.locator('#media-results-panel summary').evaluate(el=>el===document.activeElement),true,'recovery focuses stable result summary');
  assert.equal(feedRequests,requestsBefore,'browse recovery uses the already cleared export, no request');
  await page.locator('#media-query').fill('absent');await page.locator('#media-query').press('Enter');
  await page.locator('#media-status').filter({hasText:'0 indexed reports'}).waitFor();
  await recover.click();assert.equal(await page.locator('#media-query').inputValue(),'');
  await page.locator('#media-status').filter({hasText:'All indexed dates · 4 indexed reports'}).waitFor();
  await page.locator('#media-refresh').click();await page.locator('#media-status').filter({hasText:'All indexed dates · 4 indexed reports'}).waitFor();
  await page.locator('#media-clear').click();await page.locator('#media-status').filter({hasText:'Today:'}).waitFor();
  assert.match(await page.locator('#media-status').textContent(),/0 indexed reports/);assert.equal(await recover.isVisible(),true);
  timedPublication=date;
  await page.locator('#media-refresh').click();
  await page.locator('#media-status').filter({hasText:'Today: 2026-12-02 (Pacific) · 3 indexed reports'}).waitFor();
  assert.equal(await page.locator('#media-results article').count(),3,'Pacific daily totals exclude date-only records');
  const beforeMixedSearch=feedRequests;
  if(mobile)await daySearch.tap();else await daySearch.press('Enter');
  await page.locator('#media-status').filter({hasText:'4 indexed reports'}).waitFor();
  assert.match(await page.locator('#media-status').textContent(),/1 publisher-date-only/);
  assert.equal(await page.locator('#media-results article').count(),4);
  assert.equal(feedRequests,beforeMixedSearch,'the date shortcut uses the loaded index');
  await page.locator('#media-clear').click();
  console.log((mobile?'Mobile touch':'Desktop keyboard')+' mixed-date shortcut includes publisher-date-only reports while Today counts only timestamped records.');
  empty=true;await page.locator('#media-refresh').click();await page.locator('#media-status').filter({hasText:'0 indexed reports'}).waitFor();
  assert.equal(await daySearch.count(),0,'empty feed hides publisher-date search');
  assert.equal(await recover.count(),0,'no recovery promise for a genuinely empty index');
  empty=older=false;
  await page.locator('#media-query').fill('Agua');await page.locator('#media-query').press('Enter');
  await page.locator('#media-refresh').click();await page.locator('#media-status').filter({hasText:'1 indexed reports'}).waitFor();
  await page.locator('#media-language').selectOption('es');
  const refresh=async()=>{const control=page.getByRole('button',{name:'Refresh feed',exact:true});if(mobile)await control.tap();else{await control.focus();await page.keyboard.press('Enter');}};
  const startStall=async(kind)=>{
   stallMode=kind;const arrived=once(stallServer,'stall',{signal:AbortSignal.timeout(10000)});
   const [,[stalled]]=await Promise.all([refresh(),arrived]);
   assert.equal(stalled.response.headersSent,kind==='body','native server reached the intended response phase');
   await page.locator('#media-status').filter({hasText:'Loading public reporting feed'}).waitFor();
   assert.equal(await page.locator('[data-tone="positive"] strong').textContent(),'—');
   return stalled;
  };
  for(const kind of ['headers','body']){
   const stalled=await startStall(kind);
   await page.locator('#media-status').filter({hasText:'Public reporting feed timed out. Use Refresh feed to try again; counts unavailable.'}).waitFor({timeout:20000});
   assert.equal(await page.evaluate(()=>window.mediaRequestSignals.at(-1).aborted),true,'native stalled request was aborted');
   stalled.response.destroy(); // Release fixture transport even if interception retains the socket.
   assert.equal(await page.locator('#media-results article').count(),0);
   assert.equal(await page.locator('#media-clusters button').count(),0);
   assert.equal(await page.locator('#media-coverage').isVisible(),false);
   assert.equal(await recover.count(),0,'timeout never offers stories from an unavailable export');
   assert.equal(await page.locator('#media-query').inputValue(),'Agua');
   assert.equal(await page.locator('#media-language').inputValue(),'es');
   stallMode='';await refresh();await page.locator('#media-status').filter({hasText:'1 indexed reports'}).waitFor();
   assert.equal(await page.locator('#media-results article').count(),1,'native Refresh recovers the same search and filter');
   assert.equal(await page.locator('#media-results button').getAttribute('aria-label'),'Read story details: Water — Fixture outlet B');
   console.log((mobile?'Mobile':'Desktop')+' native '+kind+' timeout and Refresh recovery passed.');
  }
  const superseded=await startStall('headers');stallMode='';await refresh();
  await page.locator('#media-status').filter({hasText:'1 indexed reports'}).waitFor();
  await page.waitForTimeout(13000); // Both deadlines would now fire if the newer one leaked.
  superseded.response.destroy();
  assert.match(await page.locator('#media-status').textContent(),/1 indexed reports/);
  assert.equal(await page.evaluate(()=>window.mediaRequestSignals.at(-1).aborted),false,'successful request deadline was cleared');
  assert.equal(await page.locator('#media-language').inputValue(),'es');
  await page.locator('#media-clear').click();
  for(const [code,label] of [['pt','Portuguese (pt)'],['not a tag','not a tag']]){
    await page.locator('#media-clear').click();
    fallbackLanguage=code;await refresh();await page.locator('#media-language option').filter({hasText:label}).waitFor({state:'attached'});
    assert.deepEqual(await page.locator('#media-language option').allTextContents(),['All languages',label]);
    await page.getByRole('combobox',{name:'Language',exact:true}).selectOption({label});
    assert.equal(await page.locator('#media-language').inputValue(),code);assert.equal(await page.locator('#media-results article').count(),1);
    assert.equal((await page.locator('#media-results').textContent()).includes('Source language: '+label),true,'story metadata reuses readable names and honest raw-code fallback');
  }
  await page.evaluate(()=>{window.savedDisplayNames=Intl.DisplayNames;Intl.DisplayNames=undefined;});
  await page.locator('#media-clear').click();
  fallbackLanguage='es';await refresh();await page.locator('#media-language option[value="es"]').waitFor({state:'attached'});
  assert.deepEqual(await page.locator('#media-language option').allTextContents(),['All languages','es'],'missing DisplayNames retains usable raw code');
  assert.equal((await page.locator('#media-results').textContent()).includes('Source language: es'),true,'missing DisplayNames keeps the indexed code in story metadata');
  await page.evaluate(()=>{Intl.DisplayNames=window.savedDisplayNames;});
  console.log((mobile?'Mobile viewport':'Desktop')+' readable language selection and source-language metadata, refresh persistence, Portuguese, malformed-code and missing-API fallbacks passed.');
  await page.locator('#media-clear').click();await page.locator('#media-headline-mode').selectOption('original');bidiFixture=true;await refresh();
  await page.locator('#media-results h4').filter({hasText:'عنوان تجريبي'}).waitFor({state:'attached'});
  const originalBidi='(2026) عنوان تجريبي C++';
  for(const mode of ['original','translated']){
    await page.locator('#media-headline-mode').selectOption(mode);
    const expected=mode==='original'?originalBidi:'(2026) Synthetic C++ headline';
    const action=page.locator('#media-results button');if(mobile)await action.tap();else await action.press('Enter');
    for(const target of ['#media-results','#media-detail']){
      const heading=page.locator(target+' article h4');
      assert.equal(await heading.textContent(),expected,'displayed headline text remains exact');
      assert.equal(await heading.getAttribute('dir'),'auto');
      assert.equal(await heading.evaluate(el=>getComputedStyle(el).direction),mode==='original'?'rtl':'ltr','direction follows headline text, not source-language metadata');
      if(mode==='translated'){
        const original=page.locator(target+' p span[lang]');
        assert.equal(await original.textContent(),originalBidi);assert.equal(await original.getAttribute('lang'),'ar');
        assert.equal(await original.getAttribute('dir'),'auto');
        assert.equal(await original.evaluate(el=>getComputedStyle(el).direction),'rtl','original is isolated inside English translation attribution');
      }
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false,'mixed-direction headline fits viewport');
    await closePreview();
  }
  console.log((mobile?'Mobile touch viewport':'Desktop keyboard')+' original/translated mixed-direction headlines, exact text, isolated original and preview interaction passed.');
  fallbackLanguage='';bidiFixture=false;older=false;stale=false;invalid=false;empty=false;replacementFeed=false;
  await page.clock.setFixedTime(new Date('2026-12-03T08:00:00.000Z')); // Pacific midnight after the fixture publication day.
  await page.locator('#media-clear').click();await refresh();
  await page.locator('#media-status').filter({hasText:'Today: 2026-12-03 (Pacific) · 0 indexed reports'}).waitFor();
  await page.locator('#media-query').fill('2026-12-02');await page.locator('#media-query').press('Enter');
  await page.locator('#media-status').filter({hasText:'3 indexed reports'}).waitFor();
  console.log((mobile?'Mobile viewport':'Desktop')+' controlled Pacific midnight advances Today, excludes prior-day stories and keeps them searchable by date while native timers run.');
  // Use the real board header route; board data loading is outside this navigation check.
  await page.goto(base+'/evidence-board.html');
  const boardMagazineLink=page.getByRole('link',{name:'Magazine',exact:true});
  if(mobile)await boardMagazineLink.tap();else await boardMagazineLink.press('Enter');
  await page.waitForURL(url=>url.hash==='#magazine-title');
  await page.waitForFunction(()=>document.activeElement.id==='magazine-title');
  const magazineTitle=page.locator('h2#magazine-title');
  assert.equal(await magazineTitle.getAttribute('tabindex'),'-1','magazine arrival does not add a regular Tab stop');
  if(!mobile)assert.equal(await magazineTitle.evaluate(el=>{const s=getComputedStyle(el);return el.matches(':focus-visible')&&s.outlineStyle==='solid'&&s.outlineColor===s.color;}),true,'magazine arrival uses the paper-and-ink heading outline');
  await page.keyboard.press('Tab');
  assert.equal(await page.getByRole('navigation',{name:'Magazine sections',exact:true}).getByRole('link',{name:'Cover story',exact:true}).evaluate(el=>el===document.activeElement),true,'next Tab enters magazine section navigation');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false,'magazine arrival fits viewport');
  console.log((mobile?'Mobile touch':'Desktop keyboard')+' Evidence Board to Magazine heading arrival, ink focus outline and next-Tab section navigation passed.');
  const earth=page.locator('#earth');
  await page.waitForFunction(()=>document.getElementById('earth').getBoundingClientRect().bottom<0);
  // Allow viewport notifications to settle before sampling actual WebGL clears.
  const sampleDraws=()=>page.evaluate(async()=>{
    for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);
    return window.globeClears;
  });
  const offscreenDraws=await sampleDraws();
  assert.equal(await sampleDraws(),offscreenDraws,'magazine reading pauses offscreen Earth rendering');
  await earth.scrollIntoViewIfNeeded();
  await earth.press('ArrowRight');
  await page.waitForFunction(before=>window.globeClears>before,offscreenDraws);
  console.log((mobile?'Mobile':'Desktop')+' magazine scroll pauses WebGL drawing and returning to the globe resumes rendering.');
  await earth.press('Home');
  for(const chord of ['Control+=','Meta+-']){
    await earth.press(chord);
    assert.equal(await earth.getAttribute('data-user-zoom'),null,'browser shortcut leaves globe zoom alone');
  }
  const wheelAllowed=await earth.evaluate(canvas=>canvas.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,ctrlKey:true,deltaY:-100})));
  assert.equal(wheelAllowed,true,'focused globe leaves browser zoom wheel event uncanceled');
  await earth.press('=');
  assert.equal(await earth.getAttribute('data-user-zoom'),'1','ordinary globe zoom still works');
  console.log((mobile?'Mobile viewport':'Desktop')+' focused globe browser zoom shortcuts and ordinary globe zoom passed.');
  // Observe the rendered globe through Three's render callback without altering its animation.
  await page.evaluate(async()=>{
    const {Scene}=await import('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js');
    const prior=Scene.prototype.onBeforeRender;
    Scene.prototype.onBeforeRender=function(...args){
      prior.apply(this,args);
      window.testGlobe=this.children.find(child=>child.isGroup);
      Scene.prototype.onBeforeRender=prior;
    };
  });
  await page.waitForFunction(()=>Boolean(window.testGlobe),null,{timeout:10000});
  const readRotation=()=>page.evaluate(()=>window.testGlobe.rotation.y);
  await page.emulateMedia({reducedMotion:'reduce'});
  await earth.press('Home');
  await sampleDraws();const restingRotation=await readRotation();
  await sampleDraws();assert.equal(await readRotation(),restingRotation,'live reduced-motion preference stops idle rotation');
  await earth.press('ArrowRight');await sampleDraws();
  assert.ok(Math.abs(await readRotation()-restingRotation-.18)<1e-8,'intentional rotation settles without easing');
  await earth.press('Home');await sampleDraws();
  assert.equal(await readRotation(),restingRotation,'reset settles before regular motion resumes');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(resting=>window.testGlobe.rotation.y>resting,restingRotation);
  console.log((mobile?'Mobile viewport':'Desktop')+' live reduced-motion change stops idle Earth, preserves keyboard rotation and resumes after reset.');
  await page.route('**/three.module.js',route=>route.abort());
  await page.reload();
  await page.getByText('3D globe unavailable. Use the topic search below to explore investigations.',{exact:true}).waitFor();
  for(const selector of ['#earth','.globe-tools','.globe-hint']){
    assert.equal(await page.locator(selector).isVisible(),false,'unavailable globe hides '+selector);
  }
  const exploreFallback=page.locator('.globe-cta');
  // Sample both viewport-relative rectangles together while reload may restore scroll.
  const [statusBox,exploreBox]=await page.evaluate(()=>[
    document.getElementById('globe-status').getBoundingClientRect().toJSON(),
    document.querySelector('.globe-cta').getBoundingClientRect().toJSON()
  ]);
  assert.ok(statusBox.width>0 && statusBox.height>0);
  const horizontalGap=Math.max(statusBox.x-exploreBox.x-exploreBox.width,exploreBox.x-statusBox.x-statusBox.width);
  const verticalGap=Math.max(statusBox.y-exploreBox.y-exploreBox.height,exploreBox.y-statusBox.y-statusBox.height);
  assert.ok(Math.max(horizontalGap,verticalGap)>=7,'globe status and Explore link have readable separation');
  assert.ok(statusBox.x>=0 && statusBox.x+statusBox.width<=page.viewportSize().width+1);
  await exploreFallback.focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#globe-explore-query').evaluate(el=>el===document.activeElement),true,'Tab skips unavailable globe controls and reaches topic search');
  if(mobile)await exploreFallback.tap();else await exploreFallback.press('Enter');
  await page.waitForURL(url=>url.hash==='#explore');
  console.log((mobile?'Mobile':'Desktop')+' globe load failure hides inactive controls and leaves topic search and Explore navigation available.');
  const staticContext=await browser.newContext({javaScriptEnabled:false,viewport:mobile?{width:390,height:844}:{width:1360,height:900},isMobile:mobile,hasTouch:mobile});
  const staticPage=await staticContext.newPage();
  await staticPage.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  for(const selector of ['header .brand','header nav a:first-child']){
    await staticPage.goto(base+'/evidence-board.html');
    const home=staticPage.locator(selector);
    assert.equal(await home.getAttribute('href'),'./index.html','board home/globe links bypass the script-only preview redirect');
    if(mobile)await home.tap();else await home.press('Enter');
    await staticPage.waitForURL(url=>url.pathname==='/index.html');
    assert.equal(await staticPage.title(),'Evidence Atlas — Follow the Evidence');
    assert.equal(await staticPage.locator('.hero h1').isVisible(),true,'native link reaches the homepage with JavaScript disabled');
  }
  await staticContext.close();
  console.log((mobile?'Mobile touch viewport':'Desktop keyboard')+' board brand and globe links reach the homepage without JavaScript or preview redirect passed.');
  await context.close();
 }
 console.log('Desktop keyboard and mobile touch browser fixture checks passed, including empty-day/no-match Browse-all recovery via Enter/tap, local dated/date-only results and daily reset, exact preview focus restoration, keyboard focus visibility and next-story Tab continuation; mapped/unmapped previews, contextual/translated names, About-feed disclosure, concise status and failure cleanup retained.');
 console.log('Native HTTP header/body deadlines, Enter/tap Refresh recovery, retained query/filter, superseded timeout protection and successful deadline cleanup passed on desktop and mobile.');
}finally{await browser.close();stallServer.closeAllConnections();await new Promise(resolve=>stallServer.close(resolve));}
