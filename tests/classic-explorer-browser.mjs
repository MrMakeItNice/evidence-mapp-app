import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.EVIDENCE_BOARD_PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.EVIDENCE_BOARD_PLAYWRIGHT_MODULE).href:'playwright');
const original=await readFile(new URL('../connection-explorer.html',import.meta.url),'utf8');
const boardHtml=await readFile(new URL('../evidence-board.html',import.meta.url),'utf8');
const cases=[{id:1,title:'Fixture investigation',summary:'Public fixture summary'}];
const references=[{case_id:1,title:'Fixture source A',publisher:'Fixture archive',url:'https://records.example/a'},
  {case_id:1,title:'Fixture source B',publisher:'Fixture archive',url:'https://records.example/b'}];
// The current-citation marker may change while card geometry and content stay stable.
async function diagramMarkup(page) {
  return (await page.locator('#graph').innerHTML()).replaceAll(' aria-current="true"','');
}
const browser=await chromium.launch();
try {
  for(const baselinePinch of [true,false]) {
    const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const unexpected=[],errors=[];let requests=0;
    mobile.on('pageerror',e=>errors.push(e.message));
    await mobile.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin==='https://classic.example'&&u.pathname==='/connection-explorer.html')return route.fulfill({contentType:'text/html',body:baselinePinch?original.replace('touch-action:pinch-zoom','touch-action:none'):original});
      if(u.origin==='https://classic.example'&&u.pathname==='/paper-trails-data.json')return route.fulfill({json:{references:[]}});
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'&&u.pathname==='/functions/v1/evidence-atlas/api/cases'){requests++;return route.fulfill({json:[{id:1,title:'Mobile pinch fixture'}],headers:{'access-control-allow-origin':'*'}})}
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
      unexpected.push(u.href);return route.abort();
    });
    await mobile.goto('https://classic.example/connection-explorer.html#case=1');await mobile.waitForFunction(()=>document.querySelectorAll('#graph .node').length===1);
    await mobile.locator('#graph').scrollIntoViewIfNeeded();
    const box=await mobile.locator('#graph').boundingBox(),cards=await diagramMarkup(mobile),hash=new URL(mobile.url()).hash,beforeRequests=requests;
    assert.equal(await mobile.locator('#graph').evaluate(el=>getComputedStyle(el).touchAction),baselinePinch?'none':'pinch-zoom');
    const initial=await mobile.evaluate(()=>visualViewport.scale),session=await mobile.context().newCDPSession(mobile);
    await session.send('Input.synthesizePinchGesture',{x:box.x+box.width/2,y:box.y+box.height/4,scaleFactor:1.5,relativeSpeed:400,gestureSourceType:'touch'});
    await mobile.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const cx=box.x+box.width/2,cy=box.y+box.height/4;
    const send=async(type,distance)=>{await session.send('Input.dispatchTouchEvent',{type,touchPoints:distance?[{id:11,x:cx-distance,y:cy},{id:12,x:cx+distance,y:cy}]:[]});await mobile.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))};
    await send('touchStart',35);for(const distance of [45,60,80,100])await send('touchMove',distance);await send('touchEnd',0);
    const actual=await mobile.evaluate(()=>visualViewport.scale);
    if(baselinePinch)assert.equal(actual,initial,'baseline none blocks the explicit two-finger viewport magnification');
    else assert.ok(actual>initial*1.01,'native touch sequence magnifies browser viewport: '+JSON.stringify({initial,actual}));
    console.log('Native mobile pinch scale: '+JSON.stringify({baselinePinch,initial,actual}));
    assert.equal(await diagramMarkup(mobile),cards);assert.equal(new URL(mobile.url()).hash,hash);assert.equal(requests,beforeRequests);assert.equal(await mobile.evaluate(()=>localStorage.length),0);assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
    console.log('PASS: '+(baselinePinch?'baseline none blocks':'pinch-zoom permits')+' native browser-injected touch pinch viewport magnification over the diagram without evidence/hash/request/storage changes.');
    await mobile.close();
  }
  // Compare the static-image wrapper with the named interactive group using native AX data.
  for(const baseline of [true,false]) {
    const context=await browser.newContext({viewport:{width:1280,height:900}});
    const page=await context.newPage();
    const errors=[],unexpected=[];
    let pauseRefs=false,releaseRefs,refsPaused,pauseCases=false,releaseCases,casesPaused,rejectCases=false,caseRequests=0,unwrappedDetails=false,ignoreHashNavigation=false;
    page.on('pageerror',e=>errors.push(e.message));
    const html=baseline?original.replace('id="draftForm" aria-labelledby="formHeading"','id="draftForm"').replace('id="graph" class="graph" role="group"','id="graph" class="graph" role="img"').replace('id="contribute" aria-labelledby="contributeHeading"','id="contribute"').replace('<search aria-label="Published investigations" id="investigationSearch" tabindex="-1">','<div>').replace('</search>','</div>').replace('hidden style="margin-top:15px;gap:12px"','hidden style="margin-top:15px;display:grid;gap:12px"'):original;
    await page.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.origin==='https://classic.example'&&u.pathname==='/connection-explorer.html')return route.fulfill({contentType:'text/html',body:ignoreHashNavigation?html.replace("window.addEventListener('hashchange',navigateFromHash);",''):unwrappedDetails?html.replace('.detail,#search-status{min-width:0;overflow-wrap:anywhere}',''):html});
      if(u.origin==='https://classic.example'&&u.pathname==='/evidence-board.html')return route.fulfill({contentType:'text/html',body:boardHtml});
      if(u.origin==='https://classic.example'&&['/','/paper-trails.html'].includes(u.pathname))return route.fulfill({contentType:'text/html',body:'<h1>Navigation destination fixture</h1>'});
      if(u.origin==='https://classic.example'&&u.pathname==='/paper-trails-data.json'){if(pauseRefs)await new Promise(resolve=>{releaseRefs=resolve;refsPaused()});if(route.request().failure())return;return route.fulfill({json:{references}})}
      if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'&&u.pathname==='/functions/v1/evidence-atlas/api/cases'){
        caseRequests++;
        if(pauseCases)await new Promise(resolve=>{releaseCases=resolve;casesPaused()});
        if(route.request().failure())return;
        if(rejectCases)return route.fulfill({status:503,json:{error:'Fixture service unavailable'},headers:{'access-control-allow-origin':'*'}});
        return route.fulfill({json:cases,headers:{'access-control-allow-origin':'*'}});
      }
      if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
      unexpected.push(u.href);return route.abort();
    });
    await page.goto('https://classic.example/connection-explorer.html#case=1');
    await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
    const cdp=await page.context().newCDPSession(page);
    const {nodes}=await cdp.send('Accessibility.getFullAXTree');
    const exposed=nodes.filter(n=>!n.ignored&&n.role?.value==='button').map(n=>n.name?.value);
    for(const name of [cases[0].title,'Fixture source A · Citation 1 of 2','Fixture source B · Citation 2 of 2'])
      assert.equal(exposed.includes(name),true, name+' native accessibility-tree exposure');
    if(baseline) {
      assert.equal(nodes.some(n=>!n.ignored&&n.role?.value==='region'&&n.name?.value==='Add to your investigation'),false,'baseline contribution section lacks a named region');
      assert.equal(nodes.some(n=>!n.ignored&&n.role?.value==='search'),false,'baseline search input alone is not a search landmark');
      assert.deepEqual(nodes.filter(n=>!n.ignored&&n.role?.value==='form').map(n=>n.name?.value||''),[''],'baseline form is unnamed despite its visible heading');
      console.log('PASS: baseline has a search field but no native search landmark.');
      assert.ok(nodes.some(n=>!n.ignored&&n.role?.value==='image'&&n.name?.value==='Interactive case and source connection diagram'));
      assert.equal(await page.locator('#draftForm').evaluate(el=>el.hidden),true);
      assert.equal(await page.locator('#draftForm').isVisible(),true,'old inline display:grid overrides hidden');
      console.log('PASS: old inline grid reproduces a visible draft form despite its hidden attribute.');
      console.log('PASS: baseline reproduces image wrapper; Chromium retains focusable card buttons despite the image role.');
    } else {
      assert.ok(nodes.some(n=>!n.ignored&&n.role?.value==='search'&&n.name?.value==='Published investigations'),'native accessibility tree exposes the named search landmark');
      assert.equal(await page.title(),'Case #1: Fixture investigation | Evidence Atlas','initial case has a descriptive native document title');
      const originalCaseTitle=cases[0].title,originalSourceTitle=references[0].title;
      for(const title of ['W'.repeat(180),'WWWWWW WWWWWW WWWWWW WWWWWW WWWWWW WWWWWW WWWWWW']) {
        cases[0].title=title;references[0].title=title;
        for(const width of [320,768,1280]) {
          await page.setViewportSize({width,height:900});await page.reload();
          await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
          for(const index of [0,1]) {
            const card=page.locator('#graph .node').nth(index);
            assert.equal(await card.getAttribute('aria-label'),title+(index?' · Citation 1 of 2':''),'full title remains the card accessible name');
            const bounds=await card.evaluate(g=>{const r=g.querySelector('rect').getBBox();return Array.from(g.querySelectorAll('.card-title')).map(t=>{const b=t.getBBox();return {fits:b.x>=r.x+12-0.5&&b.x+b.width<=r.x+r.width-12+0.5,text:t.textContent}})});
            assert.ok(bounds.length>0&&bounds.length<=2&&bounds.every(b=>b.fits),'rendered title lines fit inside card padding');
            assert.ok(bounds.some(b=>b.text.endsWith('…')),'truncated title previews are marked with an ellipsis');
            await card.press('Enter');
            assert.equal(await page.locator('#inspectorHeading').textContent(),title,'keyboard inspection retains the complete original title');
            if(index)assert.equal(await page.locator('#detail a').getAttribute('href'),references[0].url);
            await page.keyboard.press('Escape');assert.equal(await card.evaluate(el=>el===document.activeElement),true);
          }
          assert.equal(await page.evaluate(()=>localStorage.length),0,'title fitting writes no private data');
        }
      }
      cases[0].title=originalCaseTitle;references[0].title=originalSourceTitle;
      await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      console.log('PASS: long unbroken and wide-word case/source title previews fit card padding with ellipses at 320/768/1280px; full accessible names, keyboard inspector titles, original source URL and Escape return remain intact without private data writes.');
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        const cards=await diagramMarkup(page),view=await page.locator('#graph').getAttribute('viewBox'),hash=new URL(page.url()).hash,requests=caseRequests,stored=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1'));
        async function expectDraftLandmark(name) {
          const {nodes:draftAX}=await cdp.send('Accessibility.getFullAXTree');
          const forms=draftAX.filter(n=>!n.ignored&&n.role?.value==='form');
          assert.deepEqual(forms.map(n=>n.name?.value),name?[name]:[],'native AX includes only the currently open named draft form');
          assert.equal(await page.getByRole('form').count(),name?1:0);
          if(name) {
            assert.equal(await page.getByRole('form',{name,exact:true}).getAttribute('id'),'draftForm');
            assert.equal(await page.locator('#formHeading').textContent(),name);
            assert.equal(await page.locator('#formHeading').count(),1);
            assert.equal(await page.locator('#draftTitle').evaluate(el=>el===document.activeElement),true,'entry still focuses the title, without a new Tab stop');
          }
        }
        await expectDraftLandmark(null);
        await page.locator('#newCase').press('Enter');await expectDraftLandmark('New case draft');
        await page.keyboard.press('Tab');assert.equal(await page.locator('#draftRelated').evaluate(el=>el===document.activeElement),true);
        await page.locator('#newTrail').press('Space');await expectDraftLandmark('New paper trail draft');
        await page.keyboard.press('Escape');await expectDraftLandmark(null);
        assert.equal(await page.locator('#newTrail').evaluate(el=>el===document.activeElement),true);
        await page.locator('#newTrail').press('Enter');await expectDraftLandmark('New paper trail draft');
        await page.locator('#cancelDraft').click();await expectDraftLandmark(null);
        assert.equal(await page.locator('#newTrail').evaluate(el=>el===document.activeElement),true);
        assert.equal(await diagramMarkup(page),cards);assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests);assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),stored);
      }
      console.log('PASS: native draft form landmark uses the current visible case/trail heading at 320/768/1280px; Enter/Space entry, type switching, title focus and Tab order work; Escape/Cancel remove the hidden landmark and restore entry focus without graph, hash, request or storage changes.');
      for(const width of [320,768,1280])for(const trigger of ['newCase','newTrail']) {
        await page.setViewportSize({width,height:900});
        const view=await page.locator('#graph').getAttribute('viewBox'),hash=new URL(page.url()).hash,requests=caseRequests,stored=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1'));
        await page.locator('#'+trigger).press('Enter');
        const title=page.getByRole('textbox',{name:'Title (required)',exact:true}),counter=page.locator('#draftTitleCount');
        assert.equal(await title.getAttribute('aria-describedby'),'draftTitleCount');
        assert.equal(await counter.textContent(),'Length: 0 / 180.');
        assert.equal(await counter.getAttribute('aria-live'),null);assert.equal(await counter.getAttribute('role'),null,'length feedback does not announce every keystroke');
        await title.fill('a'.repeat(178));await title.pressSequentially('bc');
        assert.equal(await title.inputValue(),'a'.repeat(178)+'bc');assert.equal(await counter.textContent(),'Length: 180 / 180. Limit reached.');
        await title.press('d');assert.equal((await title.inputValue()).length,180,'native maxlength blocks an extra typed unit');
        const {nodes:titleAX}=await cdp.send('Accessibility.getFullAXTree');
        const fieldAX=titleAX.find(n=>!n.ignored&&n.role?.value==='textbox'&&n.name?.value==='Title (required)');
        assert.equal(fieldAX?.description?.value,'Length: 180 / 180. Limit reached.','native accessible description exposes current length');
        assert.ok(await counter.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&el.scrollWidth<=el.clientWidth}),'counter fits viewport at the limit');
        await title.press('Backspace');assert.equal(await counter.textContent(),'Length: 179 / 180.');
        await page.keyboard.press('Escape');await page.locator('#'+trigger).press('Enter');
        assert.equal(await counter.textContent(),'Length: 179 / 180.','reopening preserves unfinished title length');
        await title.fill('A😀');assert.equal(await counter.textContent(),'Length: 3 / 180.','count matches native maxlength UTF-16 units');
        await title.fill('');assert.equal(await counter.textContent(),'Length: 0 / 180.');await page.locator('#cancelDraft').click();
        assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests);assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),stored,'editing length feedback writes no draft');
      }
      console.log('PASS: title length feedback follows native typing to 180, blocked extra input, Backspace, UTF-16 length and Escape/reopen for case/trail drafts at 320/768/1280px; native AX describes the current count without a live region, viewport overflow, graph/hash/request changes or storage writes.');
      async function expectInspectorName(name){
        const {nodes}=await cdp.send('Accessibility.getFullAXTree');
        const landmarks=nodes.filter(n=>!n.ignored&&n.role?.value==='complementary');
        assert.equal(landmarks.length,1,'single existing inspector landmark');assert.equal(landmarks[0].name?.value,name,'native inspector landmark follows visible heading');
        assert.equal(await page.locator('#inspectorHeading').count(),1,'heading ID remains unique after replacement');
        assert.equal(await page.getByRole('complementary',{name,exact:true}).getAttribute('id'),'detail');
      }
      await expectInspectorName('Fixture investigation');
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        await page.locator('#graph .node').nth(1).press('Enter');await expectInspectorName('Fixture source A');
        assert.equal(await page.locator('#caseContext').count(),0,'source inspection removes stale investigation context');
        assert.equal(await page.locator('#inspectorHeading').evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Tab');assert.equal(await page.locator('#detail a').evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Escape');assert.equal(await page.locator('#graph .node').nth(1).evaluate(el=>el===document.activeElement),true);
        await page.locator('#graph .node').first().press('Enter');await expectInspectorName('Fixture investigation');await page.keyboard.press('Escape');
      }
      console.log('PASS: native inspector complementary landmark uses the current visible case/source heading with a unique replacement ID at 320/768/1280px; heading focus, source-link Tab and Escape return remain intact.');
      const nav=page.getByRole('navigation',{name:'Explorer navigation',exact:true});
      const navLabels=['Home','Paper Trails','New Evidence Board'],navPaths=['/','/paper-trails.html','/evidence-board.html#case=1'];
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        assert.equal(await nav.getByRole('link').count(),3);
        const boxes=await nav.getByRole('link').evaluateAll(es=>es.map(e=>({text:e.textContent,href:e.getAttribute('href'),...e.getBoundingClientRect().toJSON()})));
        for(let i=0;i<3;i++) {
          assert.equal(boxes[i].text,navLabels[i]);assert.equal(new URL(boxes[i].href,page.url()).href,'https://classic.example'+navPaths[i]);
          assert.ok(boxes[i].width>=44&&boxes[i].height>=44,'header links have at least 44px targets');
          assert.ok(boxes[i].left>=0&&boxes[i].right<=width,'header targets stay within viewport');
          for(let j=0;j<i;j++)assert.ok(boxes[i].left>=boxes[j].right||boxes[i].right<=boxes[j].left||boxes[i].top>=boxes[j].bottom||boxes[i].bottom<=boxes[j].top,'header targets do not overlap');
        }
        assert.ok(await page.locator('header').evaluate(el=>el.scrollWidth<=el.clientWidth),'header wraps without horizontal overflow');
        await nav.getByRole('link',{name:'Home',exact:true}).focus();
        for(let i=0;i<3;i++) {
          if(i)await page.keyboard.press('Tab');
          assert.equal(await nav.getByRole('link',{name:navLabels[i],exact:true}).evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')&&parseFloat(getComputedStyle(el).outlineWidth)>=3),true,'native keyboard order retains visible focus');
        }
        await page.keyboard.press('Shift+Tab');assert.equal(await nav.getByRole('link',{name:'Paper Trails',exact:true}).evaluate(el=>el===document.activeElement),true);
      }
      // Pages hosts this project below the account root.
      const homeHref=await nav.getByRole('link',{name:'Home',exact:true}).getAttribute('href');
      assert.equal(new URL(homeHref,'https://classic.example/evidence-mapp-app/connection-explorer.html').pathname,'/evidence-mapp-app/');
      for(let i=0;i<3;i++) {
        await nav.getByRole('link',{name:navLabels[i],exact:true}).press('Enter');
        await page.waitForURL('https://classic.example'+navPaths[i]);
        if(i===2)await page.waitForFunction(()=>document.getElementById('heading')?.textContent==='Fixture investigation');
        else assert.equal(await page.locator('h1').textContent(),'Navigation destination fixture');
        await page.goto('https://classic.example/connection-explorer.html#case=1');
        await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      }
      await page.setViewportSize({width:320,height:900});
      await nav.getByRole('link',{name:'New Evidence Board',exact:true}).click();
      await page.waitForURL('https://classic.example/evidence-board.html#case=1');
      await page.goto('https://classic.example/connection-explorer.html#case=1');
      await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      console.log('PASS: named Classic header navigation has non-overlapping 44px targets and visible native Tab/Shift+Tab order at 320/768/1280px; Enter reaches all three existing destinations and phone pointer click reaches the board fixture.');
      const searchRegion=page.getByRole('search',{name:'Published investigations',exact:true});
      assert.equal(await page.getByRole('search').count(),1,'one focused search landmark, not a landmark for every control');
      assert.equal(await searchRegion.evaluate(el=>el.tagName),'SEARCH');
      assert.equal(await searchRegion.getAttribute('tabindex'),'-1','skip target is programmatically focusable without joining sequential Tab order');
      assert.equal(await searchRegion.locator('#searchHelp').count(),1);
      assert.equal(await searchRegion.locator('#search-status').count(),1);
      assert.equal(await searchRegion.locator('#retryLoad').count(),1);
      assert.equal(await searchRegion.locator('#results').count(),1,'quick investigation navigation stays with search');
      assert.equal(await searchRegion.locator('#graph').count(),0,'evidence diagram remains main content outside search');
      assert.equal(await searchRegion.locator('#draftForm').count(),0,'private draft editor is not part of public search');
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        const hash=new URL(page.url()).hash,cards=await diagramMarkup(page),view=await page.locator('#graph').getAttribute('viewBox');
        const field=searchRegion.getByRole('searchbox',{name:'Find an investigation',exact:true});
        await field.fill('No matching landmark fixture');
        assert.equal(await searchRegion.locator('#results button').count(),0);
        assert.equal(await searchRegion.getByRole('status').textContent(),'No matching published cases. Try another title or case ID.');
        await field.press('Enter');
        assert.equal(new URL(page.url()).hash,hash,'Enter in the search field does not submit or navigate');
        assert.equal(await field.evaluate(el=>el===document.activeElement),true);
        assert.equal(await diagramMarkup(page),cards);assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);
        await field.fill('Fixture investigation');
        assert.equal(await searchRegion.getByRole('button',{name:'Fixture investigation · Case #1',exact:true}).count(),1);
        await field.fill('');
        assert.equal(await searchRegion.locator('#results button').count(),0);
        assert.ok(await searchRegion.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'landmark preserves page reflow');
      }
      console.log('PASS: native AX exposes the single Published investigations search landmark with field/instructions/status/retry/quick suggestions, excluding diagram/private editor; no new Tab stop, filtering/Enter retain focus and case/zoom/cards at 320/768/1280px.');
      for(const forcedColors of ['none','active']) {
        await page.emulateMedia({forcedColors});
        for(const width of [320,768,1280]) {
          await page.setViewportSize({width,height:900});
          for(const trigger of ['newCase','newTrail']) {
            await page.locator('#'+trigger).click();
            const notes=page.getByRole('textbox',{name:'What does this evidence show? (optional)',exact:true});
            const stored=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),requests=caseRequests,hash=new URL(page.url()).hash;
            await page.locator('#draftTitle').fill('Notes focus fixture');
            await page.locator('#draftTitle').press('Tab');await page.keyboard.press('Tab');await page.keyboard.press('Tab');
            assert.equal(await notes.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'native Tab reaches the labeled notes editor');
            const ring=await notes.evaluate(el=>{const s=getComputedStyle(el);return {width:s.outlineWidth,style:s.outlineStyle,color:s.outlineColor,background:s.backgroundColor}});
            assert.equal(ring.width,'3px');assert.equal(ring.style,'solid');assert.notEqual(ring.color,ring.background,'notes ring remains distinct in forced colors');
            if(forcedColors==='none')assert.equal(ring.color,'rgb(100, 227, 196)','notes reuse existing mint focus color');
            assert.ok(await notes.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=3&&r.right<=innerWidth-3}),'focus outline fits narrow viewport');
            await page.keyboard.type('Evidence notes fixture');await page.keyboard.press('Enter');await page.keyboard.type('Uncertainty retained.');
            assert.equal(await notes.inputValue(),'Evidence notes fixture\nUncertainty retained.','Enter edits multiline notes without submitting');
            await page.keyboard.press('Tab');assert.equal(await page.getByRole('button',{name:'Save private draft',exact:true}).evaluate(el=>el===document.activeElement),true);
            const blurred=await notes.evaluate(el=>({focused:el===document.activeElement,visible:el.matches(':focus-visible'),outline:getComputedStyle(el).outline}));
            assert.equal(blurred.focused,false);assert.equal(blurred.visible,false,'notes lose focus-visible on blur');
            assert.equal(await notes.evaluate(el=>getComputedStyle(el).outlineStyle),'none','no outline is drawn on blurred notes: '+JSON.stringify(blurred));
            await page.keyboard.press('Shift+Tab');assert.equal(await notes.evaluate(el=>el===document.activeElement&&getComputedStyle(el).outlineWidth==='3px'),true,'reverse Tab restores visible notes focus');
            assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),stored,'focus and typing do not persist draft');
            assert.equal(caseRequests,requests);assert.equal(new URL(page.url()).hash,hash);
            await page.locator('#cancelDraft').click();
            assert.equal(await page.locator('#'+trigger).evaluate(el=>el===document.activeElement),true);
            await page.locator('#'+trigger).click();await page.locator('#draftForm').evaluate(el=>el.reset());await page.locator('#cancelDraft').click();
          }
        }
      }
      await page.emulateMedia({forcedColors:'none'});
      console.log('PASS: native Tab/Shift+Tab gives labeled draft notes a visible 3px focus ring in case/trail forms at 320/768/1280px and forced colors; multiline editing, blur, Cancel and no persistence/refetch remain intact.');
      for(const width of [320,768,1280]){
        await page.setViewportSize({width,height:900});
        for(const trigger of ['newCase','newTrail']){
          await page.locator('#'+trigger).press('Enter');const notes=page.locator('#draftNotes');
          await notes.fill('Resize fixture');await notes.scrollIntoViewIfNeeded();
          const before=await notes.boundingBox(),stored=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),requests=caseRequests,hash=new URL(page.url()).hash,view=await page.locator('#graph').getAttribute('viewBox');
          assert.equal(await notes.evaluate(el=>getComputedStyle(el).resize),'vertical');
          await page.mouse.move(before.x+before.width-3,before.y+before.height-3);await page.mouse.down();await page.mouse.move(before.x+before.width-43,before.y+before.height+57,{steps:8});await page.mouse.up();
          const after=await notes.boundingBox();assert.ok(after.height>=before.height+30,'native resize grip can grow the notes editor vertically');assert.ok(Math.abs(after.width-before.width)<=1,'diagonal resize drag cannot narrow editor');
          assert.ok(await notes.evaluate(el=>el.getBoundingClientRect().right<=innerWidth&&document.documentElement.scrollWidth<=innerWidth),'resized editor stays within page width');
          await notes.press('End');await notes.press('Enter');await page.keyboard.type('After resizing');assert.equal(await notes.inputValue(),'Resize fixture\nAfter resizing');
          await notes.press('Tab');assert.equal(await page.getByRole('button',{name:'Save private draft',exact:true}).evaluate(el=>el===document.activeElement),true);
          await page.keyboard.press('Escape');assert.equal(await page.locator('#'+trigger).evaluate(el=>el===document.activeElement),true);
          await page.keyboard.press('Enter');assert.equal(await notes.inputValue(),'Resize fixture\nAfter resizing','reopening preserves resized editor notes');
          assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),stored);assert.equal(caseRequests,requests);assert.equal(new URL(page.url()).hash,hash);assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);
          await notes.evaluate(el=>el.style.removeProperty('height'));await page.locator('#draftForm').evaluate(el=>el.reset());await page.locator('#cancelDraft').click();
        }
      }
      console.log('PASS: native diagonal resize drags grow notes vertically while retaining full form width at 320/768/1280px in both draft types; no page overflow, multiline editing/Tab/Escape/reopen and unchanged storage/case/view/request count pass.');
      for(const width of [320,768,1280]){
        await page.setViewportSize({width,height:900});
        for(const trigger of ['newCase','newTrail']){
          const stored=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),requests=caseRequests,hash=new URL(page.url()).hash;
          await page.locator('#'+trigger).press('Enter');const notes=page.locator('#draftNotes'),count=page.locator('#draftNotesCount');
          assert.equal(await count.textContent(),'Length: 0 / 4,000.');assert.equal(await notes.getAttribute('aria-describedby'),'draftNotesCount');assert.equal(await count.getAttribute('aria-live'),null);assert.equal(await count.getAttribute('role'),null,'counter does not announce every keystroke');
          await notes.fill('abc');await notes.press('End');await notes.press('Enter');await page.keyboard.type('de');assert.equal(await count.textContent(),'Length: 6 / 4,000.');
          await notes.fill('x'.repeat(4000));await page.keyboard.type('Z');assert.equal((await notes.inputValue()).length,4000,'existing native maxlength still prevents extra typing');assert.equal(await count.textContent(),'Length: 4,000 / 4,000. Limit reached.');
          const {nodes:notesAX}=await cdp.send('Accessibility.getFullAXTree');assert.ok(notesAX.some(n=>!n.ignored&&n.role?.value==='textbox'&&n.name?.value==='What does this evidence show? (optional)'&&n.description?.value==='Length: 4,000 / 4,000. Limit reached.'),'native notes description exposes limit feedback');
          await notes.press('Backspace');assert.equal(await count.textContent(),'Length: 3,999 / 4,000.');
          assert.ok(await count.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'counter wraps');
          await notes.press('Escape');await page.keyboard.press('Enter');assert.equal(await count.textContent(),'Length: 3,999 / 4,000.','reopen count matches preserved notes');
          await notes.fill('e\u0301😀');assert.equal(await count.textContent(),'Length: 4 / 4,000.','count matches native UTF-16 rule for combining/supplementary characters');
          await page.locator('#draftForm').evaluate(el=>el.reset());await page.waitForFunction(()=>document.querySelector('#draftNotesCount').textContent==='Length: 0 / 4,000.');
          assert.equal(await notes.inputValue(),'');assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),stored);assert.equal(caseRequests,requests);assert.equal(new URL(page.url()).hash,hash);
          await page.locator('#cancelDraft').click();
        }
      }
      console.log('PASS: Notes length counter/description tracks native multiline input, 4000 limit/blocked typing, deletion, UTF-16 text, Escape/reopen and reset at 320/768/1280px for both draft types without storage/refetch/case changes or keystroke live announcements.');
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        await page.locator('#newCase').click();await page.locator('#draftTitle').fill('Unfinished clear-search fixture');
        const cards=await diagramMarkup(page),view=await page.locator('#graph').getAttribute('viewBox'),hash=new URL(page.url()).hash,heading=await page.locator('#detail h2').textContent(),requests=caseRequests,stored=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1'));
        const field=page.getByRole('searchbox',{name:'Find an investigation',exact:true}),clear=page.getByRole('button',{name:'Clear search',exact:true});
        assert.equal(await clear.isVisible(),false);
        for(const [query,key] of [['Fixture','Enter'],['No matching clear fixture','Space'],['   ','Enter']]) {
          await field.fill(query);assert.equal(await clear.isVisible(),true);
          assert.equal(await page.getByRole('search',{name:'Published investigations'}).getByRole('button',{name:'Clear search',exact:true}).count(),1);
          const count=await page.locator('#results button').count();
          await field.press('Tab');for(let i=0;i<count;i++)await page.keyboard.press('Tab');
          assert.equal(await clear.evaluate(el=>el===document.activeElement),true,'Clear follows suggestions in native Tab order');
          assert.ok(await clear.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.right<=innerWidth}));
          await page.keyboard.press(key);
          assert.equal(await field.inputValue(),'');assert.equal(await field.evaluate(el=>el===document.activeElement),true);
          assert.equal(await clear.isVisible(),false);assert.equal(await page.locator('#results button').count(),0);
          assert.match(await page.locator('#search-status').textContent(),/^Type a title or case ID to search/);
          assert.equal(await diagramMarkup(page),cards);assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);assert.equal(new URL(page.url()).hash,hash);assert.equal(await page.locator('#detail h2').textContent(),heading);
          assert.equal(await page.locator('#draftTitle').inputValue(),'Unfinished clear-search fixture');assert.equal(await page.locator('#draftForm').isVisible(),true);assert.equal(caseRequests,requests);assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),stored);
        }
        await field.fill('Fixture');assert.equal(await page.locator('#results button').count(),1,'filtering works again after clearing');await field.fill('');
        await page.locator('#draftTitle').fill('');await page.locator('#cancelDraft').click();
      }
      console.log('PASS: named Clear search follows suggestions, supports native Enter/Space at 320/768/1280px, clears matches/no-match/whitespace and returns input focus without changing investigation/view/evidence/private form/storage or refetching.');
      assert.equal(await page.locator('#search').getAttribute('aria-keyshortcuts'),'Control+K Meta+K');
      for(const width of [320,768,1280])for(const modifier of ['Control','Meta']) {
        await page.setViewportSize({width,height:900});await page.locator('#search').fill('Fixture');
        const card=page.locator('#graph .node').first(),source=page.locator('#graph .node').nth(1);
        const cards=await diagramMarkup(page),view=await page.locator('#graph').getAttribute('viewBox'),hash=new URL(page.url()).hash,requests=caseRequests;
        for(const origin of ['card','heading','sourceLink']) {
          if(origin==='card')await card.focus();
          else if(origin==='heading')await card.press('Enter');
          else{await source.press('Enter');await page.keyboard.press('Tab');assert.equal(await page.locator('#detail a').evaluate(el=>el===document.activeElement),true)}
          await page.keyboard.press(modifier+'+k');
          const shortcutState=await page.locator('#search').evaluate(el=>({focused:el===document.activeElement,start:el.selectionStart,end:el.selectionEnd,length:el.value.length,top:el.getBoundingClientRect().top,bottom:el.getBoundingClientRect().bottom,height:innerHeight}));
          assert.ok(shortcutState.focused&&shortcutState.start===0&&shortcutState.end===shortcutState.length&&shortcutState.top>=0&&shortcutState.bottom<=shortcutState.height,'shortcut state '+JSON.stringify({width,modifier,origin,...shortcutState}));
          assert.equal(await page.locator('#search').inputValue(),'Fixture');assert.equal(await page.locator('#results button').count(),1);
          assert.equal(await diagramMarkup(page),cards);assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests);
        }
        await page.keyboard.type('No shortcut match');assert.equal(await page.locator('#search').inputValue(),'No shortcut match','typing replaces selected query');assert.equal(await page.locator('#results button').count(),0);
        await page.locator('#search').fill('');
      }
      const guardResults=await page.evaluate(()=>{
        const graph=document.querySelector('#graph'),detail=document.querySelector('#detail'),editor=document.createElement('div');editor.contentEditable='true';detail.append(editor);
        const send=(el,options)=>{const event=new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true,cancelable:true,...options});el.dispatchEvent(event);return event.defaultPrevented};
        const results=[send(document.querySelector('#draftTitle')),send(editor),send(graph,{isComposing:true}),send(graph,{shiftKey:true}),send(graph,{altKey:true}),send(graph,{ctrlKey:false}),send(graph,{metaKey:true}),send(document.body)];editor.remove();return results;
      });assert.deepEqual(guardResults,Array(8).fill(false),'editing/composition/unsupported modifiers/outside scope are not intercepted');
      console.log('PASS: native Control+K/Meta+K from diagram cards, details headings and source links reveals/selects search at 320/768/1280px; replacement typing works without case/view/evidence/refetch changes, and synthetic editing/composition/modifier/scope guards remain untouched.');
      assert.ok(nodes.some(n=>!n.ignored&&n.role?.value==='group'&&n.name?.value==='Interactive case and source connection diagram'));
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});await page.reload();
        await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
        assert.ok(await page.locator('#skipDiagram').evaluate(el=>el.getBoundingClientRect().bottom<0),'skip link initially offscreen');
        await page.keyboard.press('Tab');
        assert.equal(await page.locator('#skipDiagram').evaluate(el=>el===document.activeElement),true,'skip link is first keyboard stop');
        assert.ok(await page.locator('#skipDiagram').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.right<=innerWidth}),'focused skip link is visible');
        const hash=new URL(page.url()).hash,view=await page.locator('#graph').getAttribute('viewBox');
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('#graph').evaluate(el=>el===document.activeElement),true);
        assert.equal(await page.locator('#graph').getAttribute('tabindex'),'-1');
        assert.equal(await page.locator('#graph').evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
        assert.ok(await page.locator('#graph').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}),'diagram brought into view');
        assert.equal(new URL(page.url()).hash,hash,'skip does not replace the case hash');
        assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);
        await page.keyboard.press('Tab');
        assert.equal(await page.locator('#graph .node').first().evaluate(el=>el===document.activeElement),true,'Tab enters first evidence card');
        await page.keyboard.press('Enter');await page.keyboard.press('Escape');
        assert.equal(await page.locator('#graph .node').first().evaluate(el=>el===document.activeElement),true);
        assert.equal(await page.locator('#graph .node').count(),3);
      }
      console.log('PASS: first-Tab skip link appears on focus, Enter focuses and reveals the evidence diagram, Tab reaches its first card, Enter/Escape still work, and case hash/zoom remain unchanged at 320/768/1280px.');
      async function skipToSearch(nextId) {
        await page.locator('#skipDiagram').press('Tab');
        const skip=page.locator('#skipSearch');assert.equal(await skip.evaluate(el=>el===document.activeElement),true,'search skip is the second native Tab stop');
        assert.ok(await skip.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.right<=innerWidth}),'focused search skip is visible');
        const hash=new URL(page.url()).hash,requests=caseRequests;
        await skip.press('Enter');
        const region=page.getByRole('search',{name:'Published investigations',exact:true});
        assert.equal(await region.evaluate(el=>el===document.activeElement&&el.tabIndex===-1&&getComputedStyle(el).outlineWidth==='3px'),true,'skip focuses the existing named search region');
        assert.ok(await region.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}),'search instructions and status are brought into view');
        await page.keyboard.press('Tab');assert.equal(await page.locator('#'+nextId).evaluate(el=>el===document.activeElement),true,'Tab continues to the actionable search control');
        assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests);
      }
      for(const width of [320,768,1280])for(const forced of [false,true]) {
        await page.setViewportSize({width,height:900});await page.emulateMedia({forcedColors:forced?'active':'none'});
        const graph=await diagramMarkup(page),view=await page.locator('#graph').getAttribute('viewBox'),stored=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1'));
        await skipToSearch('search');assert.equal(await diagramMarkup(page),graph);assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),stored);
      }
      await page.emulateMedia({forcedColors:'none'});
      console.log('PASS: second-Tab search skip reveals/focuses the existing named search region, preserves case/view/graph/requests/private storage, and Tab reaches search at 320/768/1280px including forced colors.');

      for(const forced of [false,true]) {
        await page.emulateMedia({forcedColors:forced?'active':'none'});
        for(const width of [320,768,1280]) {
          await page.setViewportSize({width,height:900});
          for(const zoomed of [false,true]) {
            await page.locator('#resetView').click();if(zoomed)await page.locator('#zoomIn').click();
            const hash=new URL(page.url()).hash;
            await page.locator('#resetView').press('Tab');
            for(const i of [0,1,2]) {
              const card=page.locator('#graph .node').nth(i);
              assert.equal(await card.evaluate(el=>el===document.activeElement),true);
              const ring=await card.locator('rect').first().evaluate(el=>{const s=getComputedStyle(el);return {width:s.strokeWidth,stroke:s.stroke,vector:s.vectorEffect}});
              assert.equal(ring.width,'3px','focus is drawn on the full card border');
              assert.equal(ring.vector,'non-scaling-stroke','focus thickness does not shrink with diagram scale');
              assert.notEqual(ring.stroke,'none');if(!forced)assert.equal(ring.stroke,'rgb(255, 255, 255)');
              if(i)assert.equal(await card.locator('circle').count(),0,'source card indicator does not depend on a circular icon');
              if(i<2)await page.keyboard.press('Tab');
            }
            await page.keyboard.press('Shift+Tab');
            assert.equal(await page.locator('#graph .node').nth(1).evaluate(el=>el===document.activeElement),true);
            await page.keyboard.press('Enter');
            assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
            const currentCard=page.locator('#graph .node').nth(1),border=currentCard.locator('rect').first();
            assert.equal(await currentCard.getAttribute('aria-current'),'true');
            assert.equal(await border.evaluate(el=>getComputedStyle(el).strokeDasharray),'5px, 3px','the source remains visibly current while focus moves to details');
            await page.keyboard.press('Escape');
            assert.equal(await currentCard.evaluate(el=>el===document.activeElement),true);
            assert.equal(await border.evaluate(el=>getComputedStyle(el).strokeWidth),'3px');
            assert.equal(await border.evaluate(el=>getComputedStyle(el).strokeDasharray),'none','keyboard focus uses a solid border');
            assert.equal(new URL(page.url()).hash,hash);
          }
        }
      }
      await page.emulateMedia({forcedColors:'none'});await page.locator('#resetView').click();
      console.log('PASS: native Tab/Shift+Tab exposes a 3px non-scaling full-card focus stroke on case/source cards at 320/768/1280px and 100%/125% diagram zoom, including forced colors; Enter moves focus to details, Escape restores the card ring, blur reveals the dashed current-source border and case identity is unchanged.');
      assert.equal(await page.locator('#graph').getAttribute('aria-describedby'),'diagramKeys');
      assert.match(await page.locator('#diagramKeys').textContent(),/arrow keys to pan the view/);
      const keyboardHelp=page.locator('#keyboardHelp'),keyboardSummary=keyboardHelp.locator('summary');
      assert.equal(await keyboardHelp.evaluate(el=>el.open),false,'keyboard guide starts collapsed');
      assert.equal(await page.locator('#diagramKeys').textContent(),await page.locator('#keyboardGuideText').textContent(),'persistent diagram description matches the visible guide');
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        for(const forced of [false,true]) {
          await page.emulateMedia({forcedColors:forced?'active':'none'});
          const cards=await diagramMarkup(page),view=await page.locator('#graph').getAttribute('viewBox'),hash=new URL(page.url()).hash,requests=caseRequests,stored=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1'));
          assert.equal(await page.locator('#keyboardGuideText').isVisible(),false);
          const closedSearchTop=await page.locator('#search').evaluate(el=>el.getBoundingClientRect().top+scrollY);
          await page.getByRole('link',{name:'New Evidence Board',exact:true}).press('Tab');
          assert.equal(await keyboardSummary.evaluate(el=>el===document.activeElement),true,'native Tab discovers the guide before search');
          const summaryBox=await keyboardSummary.boundingBox();
          assert.ok(summaryBox.width>=44&&summaryBox.height>=44&&summaryBox.x>=0&&summaryBox.x+summaryBox.width<=width,'guide has a 44px target within the viewport');
          const outline=await keyboardSummary.evaluate(el=>{const s=getComputedStyle(el);return {width:s.outlineWidth,style:s.outlineStyle}});
          assert.equal(outline.width,'3px');assert.notEqual(outline.style,'none');
          for(const open of [false,true,false]) {
            if(open)await keyboardSummary.press('Enter');else if(await keyboardHelp.evaluate(el=>el.open))await keyboardSummary.press('Space');
            assert.equal(await keyboardHelp.evaluate(el=>el.open),open);
            assert.equal(await page.locator('#keyboardGuideText').isVisible(),open);
            const {nodes:guideAX}=await cdp.send('Accessibility.getFullAXTree');
            const summaryAX=guideAX.find(n=>!n.ignored&&n.name?.value==='Keyboard guide'&&n.properties?.some(p=>p.name==='expanded'));
            assert.ok(summaryAX,'native summary exposes disclosure state');assert.equal(summaryAX.properties.find(p=>p.name==='expanded').value.value,open);
            const diagramAX=guideAX.find(n=>!n.ignored&&n.role?.value==='group'&&n.name?.value==='Interactive case and source connection diagram');
            assert.match(diagramAX?.description?.value??'',/arrow keys to pan the view/,'diagram retains its keyboard description when guide is closed or open');
            assert.match(diagramAX.description.value,/Escape stops an active drag/);
            if(open)assert.ok(await page.locator('#search').evaluate(el=>el.getBoundingClientRect().top+scrollY)>closedSearchTop+44,'collapsed guide saves meaningful space above search');
          }
          await keyboardSummary.press('Tab');assert.equal(await page.locator('#search').evaluate(el=>el===document.activeElement),true,'closed guide leads directly to search');
          await keyboardSummary.scrollIntoViewIfNeeded();
          const pointerBox=await keyboardSummary.boundingBox();
          await page.mouse.click(pointerBox.x+pointerBox.width/2,pointerBox.y+pointerBox.height-3);
          assert.equal(await keyboardHelp.evaluate(el=>el.open),true,'bottom padding is part of the pointer target');
          await keyboardSummary.click();assert.equal(await keyboardHelp.evaluate(el=>el.open),false);
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'guide creates no horizontal overflow');
          assert.equal(await diagramMarkup(page),cards);assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests);assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),stored);
        }
      }
      await page.emulateMedia({forcedColors:'none'});
      console.log('PASS: native Keyboard guide disclosure saves space above search at 320/768/1280px; Enter/Space, Tab to search, padded pointer target, 44px sizing, focus and forced colors work; native AX expanded state and diagram instructions survive collapse without diagram, hash, request or draft-storage changes.');
      const readView=async()=> (await page.locator('#graph').getAttribute('viewBox')).split(' ').map(Number);
      await page.evaluate(()=>{window.diagramWheelChecks=[];document.querySelector('#graph').addEventListener('wheel',e=>window.diagramWheelChecks.push({ctrl:e.ctrlKey,meta:e.metaKey,prevented:e.defaultPrevented,trusted:e.isTrusted,dx:e.deltaX,dy:e.deltaY}),{passive:true})});
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});await page.locator('#resetView').click();
        const cards=await diagramMarkup(page),view=await readView(),hash=new URL(page.url()).hash,requests=caseRequests,stored=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),status=await page.locator('#zoomStatus').textContent();
        for(const horizontal of [-120,120]) {
          await page.locator('#graph').hover();const before=await page.evaluate(()=>window.diagramWheelChecks.length);
          await page.mouse.wheel(horizontal,0);await page.waitForFunction(n=>window.diagramWheelChecks.length>n,before);
          const event=await page.evaluate(()=>window.diagramWheelChecks.at(-1));
          assert.equal(event.trusted,true);assert.equal(event.dx,horizontal);assert.equal(event.dy,0);assert.equal(event.prevented,false,'horizontal scrolling is not consumed as diagram zoom');
          assert.deepEqual(await readView(),view,'horizontal wheel preserves diagram view');assert.equal(await page.locator('#zoomStatus').textContent(),status);
        }
        const zero=await page.locator('#graph').evaluate(el=>{const e=new WheelEvent('wheel',{deltaX:0,deltaY:0,bubbles:true,cancelable:true});el.dispatchEvent(e);return e.defaultPrevented});
        assert.equal(zero,false,'synthetic zero-delta wheel is a no-op');assert.deepEqual(await readView(),view);
        for(const modifier of ['Control','Meta']) {
          for(const delta of [-100,100]) {
            await page.locator('#graph').hover();const before=await page.evaluate(()=>window.diagramWheelChecks.length);
            await page.keyboard.down(modifier);
            try{await page.mouse.wheel(0,delta);await page.waitForFunction(n=>window.diagramWheelChecks.length>n,before)}finally{await page.keyboard.up(modifier)}
            const event=await page.evaluate(()=>window.diagramWheelChecks.at(-1));
            assert.equal(event.trusted,true);assert.equal(event[modifier==='Control'?'ctrl':'meta'],true);assert.equal(event.prevented,false,'browser zoom gesture is not cancelled by the diagram');
            assert.deepEqual(await readView(),view,'modified wheel does not zoom the evidence diagram');assert.equal(await page.locator('#zoomStatus').textContent(),status);
          }
        }
        await page.locator('#graph').hover();const before=await page.evaluate(()=>window.diagramWheelChecks.length);
        await page.mouse.wheel(0,-100);await page.waitForFunction(n=>window.diagramWheelChecks.length>n,before);
        const ordinary=await page.evaluate(()=>window.diagramWheelChecks.at(-1));assert.equal(ordinary.trusted,true);assert.equal(ordinary.ctrl,false);assert.equal(ordinary.meta,false);assert.equal(ordinary.prevented,true);
        assert.ok((await readView())[2]<view[2],'ordinary wheel still zooms diagram');await page.locator('#resetView').click();
        await page.locator('#graph').hover();const positiveBefore=await page.evaluate(()=>window.diagramWheelChecks.length);
        await page.mouse.wheel(0,100);await page.waitForFunction(n=>window.diagramWheelChecks.length>n,positiveBefore);
        assert.ok((await readView())[2]>view[2],'positive vertical wheel still zooms out');await page.locator('#resetView').click();

        assert.equal(await diagramMarkup(page),cards);assert.deepEqual(await readView(),view);assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests);assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),stored);
      }
      console.log('PASS: trusted horizontal wheel in both directions and synthetic zero deltas preserve diagram zoom/status; trusted vertical wheel still zooms in/out. Trusted Control/Meta wheel events in both directions remain uncancelled with unchanged diagram zoom/status at 320/768/1280px; ordinary wheel still zooms and Reset restores the view without graph, hash, request or draft-storage changes. Browser page magnification and physical trackpad pinch remain manual checks.');

      assert.match(await page.locator('#diagramKeys').textContent(),/Escape stops an active drag/);
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        for(const zoomClicks of [1,5]) {
          await page.locator('#resetView').click();
          for(let i=0;i<zoomClicks;i++)await page.locator('#zoomIn').click();
          const start=await readView(),cards=await diagramMarkup(page),hash=new URL(page.url()).hash,zoomText=await page.locator('#zoomStatus').textContent();
          await page.locator('#resetView').press('Tab');
          assert.deepEqual(await readView(),start,'already visible case keeps its position on keyboard entry');
          for(const [index,key] of [[0,null],[1,'Tab'],[2,'Tab'],[1,'Shift+Tab'],[0,'Shift+Tab']]) {
            if(key)await page.keyboard.press(key);
            const card=page.locator('#graph .node').nth(index);
            assert.equal(await card.evaluate(el=>el===document.activeElement),true,'native Tab/Shift+Tab reaches the expected card');
            const visible=await card.evaluate(el=>{const r=el.querySelector('rect').getBoundingClientRect(),g=el.ownerSVGElement.getBoundingClientRect();return {ok:r.left>=g.left-1&&r.right<=g.right+1&&r.top>=g.top-1&&r.bottom<=g.bottom+1&&r.top>=-1&&r.bottom<=innerHeight+1,rect:r.toJSON(),graph:g.toJSON(),height:innerHeight}});
            assert.ok(visible.ok,`keyboard card ${index} fully visible at ${width}px, zoom clicks ${zoomClicks}: ${JSON.stringify(visible)}`);
            assert.deepEqual((await readView()).slice(2),start.slice(2),'keyboard reveal preserves zoom');
            assert.equal(await page.locator('#zoomStatus').textContent(),zoomText);
            assert.equal(await diagramMarkup(page),cards);
            assert.equal(new URL(page.url()).hash,hash);
          }
        }
        await page.locator('#resetView').click();await page.locator('#zoomIn').click();
        await page.locator('#graph').scrollIntoViewIfNeeded();
        const beforePointer=await readView();
        const point=await page.locator('#graph .node').nth(1).evaluate(el=>{const r=el.querySelector('rect').getBoundingClientRect(),g=el.ownerSVGElement.getBoundingClientRect();return {x:(Math.max(r.left,g.left)+Math.min(r.right,g.right))/2,y:(Math.max(r.top,g.top)+Math.min(r.bottom,g.bottom))/2}});
        await page.mouse.click(point.x,point.y);
        assert.equal(await page.locator('#detail h2').textContent(),'Fixture source A');
        assert.deepEqual(await readView(),beforePointer,'pointer inspection does not recenter a partially clipped source card');
      }
      await page.locator('#resetView').click();
      console.log('PASS: native Tab/Shift+Tab reveals cards at 125%/maximum zoom across 320/768/1280px, preserving zoom/evidence; pointer inspection preserves view.');

      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        for(const zoomed of [false,true]) {
          await page.locator('#resetView').click();if(zoomed)await page.locator('#zoomIn').click();
          await page.locator('#graph').scrollIntoViewIfNeeded();
          const box=await page.locator('#graph').boundingBox(),x=box.x+12,y=box.y+12;
          const start=await readView(),cards=await diagramMarkup(page),hash=new URL(page.url()).hash;
          for(const button of ['right','middle']) {
            await page.mouse.move(x,y);await page.mouse.down({button});await page.mouse.move(x+20,y+10,{steps:2});await page.mouse.up({button});
            await page.keyboard.press('Escape');
            assert.deepEqual(await readView(),start,button+' button does not initiate diagram panning');
          }
          await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+20,y+10,{steps:2});
          const moved=await readView(),focus=await page.evaluate(()=>document.activeElement?.id);assert.notDeepEqual(moved,start,'native held drag pans before cancellation');
          assert.deepEqual(moved.slice(2),start.slice(2));
          await page.keyboard.press('Escape');
          await page.mouse.move(x+40,y+20,{steps:2});
          assert.deepEqual(await readView(),moved,'Escape stops held-pointer movement at the current view');
          await page.mouse.up();await page.mouse.move(x+50,y+25);assert.deepEqual(await readView(),moved,'released pointer does not resume cancelled pan');
          assert.equal(await page.evaluate(()=>document.activeElement?.id),focus,'cancelling does not steal focus');
          assert.equal(await diagramMarkup(page),cards);assert.equal(new URL(page.url()).hash,hash);
          await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+10,y+5);await page.mouse.up();
          assert.notDeepEqual(await readView(),moved,'a fresh drag works after Escape');
          await page.locator('#resetView').click();
        }
      }
      console.log('PASS: native right/middle drags leave diagram view unchanged; native held main-button mouse drag pans then Escape stops further movement at 320/768/1280px and 100%/125% scale; zoom/cards/hash/focus stay intact and a fresh drag works.');
      assert.equal(await page.locator('#panTools').getAttribute('open'),null);
      assert.equal(await page.getByRole('button',{name:'Move view left',exact:true}).count(),0,'collapsed controls are outside accessible buttons');
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        const disclosure=page.locator('#panTools summary'),beforeDisclosure=await readView(),disclosureHash=new URL(page.url()).hash;
        const target=await disclosure.evaluate(el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height,left:r.left,right:r.right,viewport:innerWidth,display:getComputedStyle(el).display}});
        assert.ok(target.width>=44&&target.height>=44&&target.left>=0&&target.right<=target.viewport,'pan disclosure has a complete 44px target within the viewport');assert.equal(target.display,'list-item','native disclosure marker retained');
        await disclosure.click({position:{x:target.width/2,y:target.height-3}});assert.equal(await page.locator('#panLeft').isVisible(),true,'new lower padding is clickable');
        assert.deepEqual(await readView(),beforeDisclosure);assert.equal(new URL(page.url()).hash,disclosureHash);
        await disclosure.press('Space');assert.equal(await page.locator('#panLeft').isVisible(),false);assert.equal(await disclosure.evaluate(el=>el===document.activeElement),true);
        await page.locator('#panTools summary').press('Enter');
        assert.equal(await page.locator('#panLeft').isVisible(),true);
        for(const zoomed of [false,true]) {
          await page.locator('#resetView').click();if(zoomed)await page.locator('#zoomIn').click();
          const initial=await readView(),cards=await page.locator('#graph .node').evaluateAll(els=>els.map(el=>el.outerHTML)),hash=new URL(page.url()).hash;
          for(const [id,dx,dy] of [['panRight',1,0],['panDown',0,1],['panLeft',-1,0],['panUp',0,-1]]) {
            const before=await readView(),button=page.locator('#'+id);await button.click();const after=await readView();
            assert.ok(Math.abs(after[0]-before[0]-dx*before[2]/10)<1e-8);
            assert.ok(Math.abs(after[1]-before[1]-dy*before[3]/10)<1e-8);
            assert.deepEqual(after.slice(2),before.slice(2));
            assert.ok(await button.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth}));
          }
          const restored=await readView();initial.forEach((n,i)=>assert.ok(Math.abs(restored[i]-n)<1e-8));
          assert.deepEqual(await page.locator('#graph .node').evaluateAll(els=>els.map(el=>el.outerHTML)),cards);
          assert.equal(new URL(page.url()).hash,hash);
          await page.locator('#panLeft').press('Space');assert.ok((await readView())[0]<initial[0]);
          await page.locator('#resetView').click();assert.deepEqual(await readView(),[0,0,760,520]);
        }
        await page.locator('#panTools summary').press('Enter');
        assert.equal(await page.locator('#panLeft').isVisible(),false);
      }
      console.log('PASS: 44px native movement disclosure fits 320/768/1280px, lower-padding pointer activation opens it, Space closes with retained focus and no view/hash change; disclosure opens/closes by keyboard; four single-click pan buttons preserve zoom/cards/hash at 100%/125% and 320/768/1280px, have 44px targets, support Space, and Reset restores the view.');

      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        for(const cardIndex of [0,1])for(const zoomed of [false,true]) {
          await page.locator('#resetView').click();
          if(zoomed)await page.locator('#zoomIn').click();
          const card=page.locator('#graph .node').nth(cardIndex);
          await card.focus();
          const initial=await readView(),cards=await page.locator('#graph .node').evaluateAll(els=>els.map(el=>el.outerHTML)),hash=new URL(page.url()).hash;
          const scroll=await page.evaluate(()=>scrollY),zoomText=await page.locator('#zoomStatus').textContent();
          for(const [key,dx,dy] of [['ArrowRight',1,0],['ArrowDown',0,1],['ArrowLeft',-1,0],['ArrowUp',0,-1]]) {
            const before=await readView();await page.keyboard.press(key);const after=await readView();
            assert.ok(Math.abs(after[0]-before[0]-dx*before[2]/10)<1e-8);
            assert.ok(Math.abs(after[1]-before[1]-dy*before[3]/10)<1e-8);
            assert.deepEqual(after.slice(2),before.slice(2),'panning preserves zoom');
            assert.equal(await card.evaluate(el=>el===document.activeElement),true);
            assert.equal(await page.evaluate(()=>scrollY),scroll,'diagram arrows do not scroll the page');
          }
          const restored=await readView();initial.forEach((n,i)=>assert.ok(Math.abs(restored[i]-n)<1e-8));
          assert.deepEqual(await page.locator('#graph .node').evaluateAll(els=>els.map(el=>el.outerHTML)),cards,'pan does not move or rebuild evidence cards');
          assert.equal(new URL(page.url()).hash,hash);
          assert.equal(await page.locator('#zoomStatus').textContent(),zoomText);
          await page.keyboard.press('Shift+ArrowRight');assert.deepEqual(await readView(),restored,'modified arrows untouched');
          await page.keyboard.press('Enter');assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
          await page.keyboard.press('Escape');assert.equal(await card.evaluate(el=>el===document.activeElement),true);
          const returnedView=await readView(); // Escape may reveal a card clipped by zoom; the text-field arrow must preserve that returned view.
          await page.locator('#search').fill('Fixture');await page.locator('#search').press('ArrowLeft');
          assert.deepEqual(await readView(),returnedView,'arrow in text input does not pan');
        }
      }
      assert.match(await page.locator('#diagramKeys').textContent(),/Home centers the focused card without changing zoom/);
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        for(const cardIndex of [0,1])for(const zoomed of [false,true]) {
          await page.locator('#resetView').click();if(zoomed)await page.locator('#zoomIn').click();
          const card=page.locator('#graph .node').nth(cardIndex);
          await card.focus();
          const point=await card.locator('rect').first().evaluate(el=>({x:Number(el.getAttribute('x'))+Number(el.getAttribute('width'))/2,y:Number(el.getAttribute('y'))+Number(el.getAttribute('height'))/2}));
          const cards=await page.locator('#graph .node').evaluateAll(els=>els.map(el=>el.outerHTML)),hash=new URL(page.url()).hash;
          for(let i=0;i<8;i++)await page.keyboard.press('ArrowRight');
          const before=await readView(),zoomText=await page.locator('#zoomStatus').textContent(),scroll=await page.evaluate(()=>scrollY);
          assert.ok(point.x<before[0],'fixture pans the focused card out of the diagram view');
          await page.keyboard.press('Home');
          const centered=await readView();
          assert.ok(Math.abs(centered[0]+centered[2]/2-point.x)<1e-8);
          assert.ok(Math.abs(centered[1]+centered[3]/2-point.y)<1e-8);
          assert.deepEqual(centered.slice(2),before.slice(2),'Home preserves diagram scale');
          assert.equal(await page.locator('#zoomStatus').textContent(),zoomText);
          assert.equal(await card.evaluate(el=>el===document.activeElement),true);
          assert.equal(await page.evaluate(()=>scrollY),scroll,`card Home does not scroll the whole page at ${width}px, card ${cardIndex}, zoomed=${zoomed}`);
          assert.ok(await card.locator('rect').first().evaluate(el=>{const c=el.getBoundingClientRect(),g=el.closest('svg').getBoundingClientRect();return c.left>=g.left&&c.right<=g.right&&c.top>=g.top&&c.bottom<=g.bottom}),'centered evidence card is fully in view');
          assert.deepEqual(await page.locator('#graph .node').evaluateAll(els=>els.map(el=>el.outerHTML)),cards,'evidence coordinates/content are unchanged');
          assert.equal(new URL(page.url()).hash,hash);
          await page.keyboard.press('Home');assert.deepEqual(await readView(),centered,'centering is repeatable');
          await page.keyboard.press('ArrowRight');const modified=await readView();
          await page.keyboard.press('Control+Home');assert.deepEqual(await readView(),modified,'modified Home is not intercepted');
          await page.waitForFunction(()=>scrollY===0); // Let native page scrolling finish before the next card-recovery interaction.
          await page.keyboard.press('Home');
          await page.keyboard.press('Enter');await page.keyboard.press('Escape');
          assert.equal(await card.evaluate(el=>el===document.activeElement),true,'inspection and Escape retain the recovered card');
          const view=await readView();await page.locator('#search').fill('Fixture');await page.locator('#search').press('Home');
          assert.deepEqual(await readView(),view,'text-field Home does not pan the diagram');
          assert.equal(await page.locator('#search').evaluate(el=>el.selectionStart),0,'native text-field Home still moves the caret');
        }
      }
      console.log('PASS: native Home recovers an off-view focused case/source card at 320/768/1280px and 100%/125% diagram scale, preserving zoom/focus/hash/card data/page scroll; centering repeats, Enter/Escape still work and modified/text-field Home retain native behavior.');
      await page.locator('#search').fill('');await page.locator('#resetView').click();
      console.log('PASS: all four native arrow keys pan the diagram from case/source cards at 100%/125% and 320/768/1280px; focus, zoom, evidence coordinates and case hash stay intact, page scrolling is prevented, and modified/text-input arrows plus Enter/Escape keep their behavior.');
      assert.equal(await page.locator('#zoomStatus').getAttribute('role'),'status');
      assert.equal(await page.locator('#zoomStatus').getAttribute('aria-atomic'),'true');
      for(const id of ['zoomIn','zoomOut','resetView'])assert.equal(await page.locator('#'+id).getAttribute('aria-describedby'),'zoomStatus');
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        const targets=await page.locator('#zoomIn, #zoomOut, #resetView').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {id:el.id,width:r.width,height:r.height,left:r.left,right:r.right,viewport:innerWidth}}));
        for(const target of targets) {
          assert.ok(target.width>=44&&target.height>=44,target.id+' has a 44px minimum pointer target');
          assert.ok(target.left>=0&&target.right<=target.viewport,target.id+' fits the viewport');
        }
        for(let i=1;i<targets.length;i++)assert.ok(targets[i].left>=targets[i-1].right,'zoom targets do not overlap');
        await page.locator('#resetView').press('Enter');
        const caseHash=new URL(page.url()).hash,title=await page.locator('#detail h2').textContent();
        assert.equal(await page.locator('#zoomStatus').textContent(),'Diagram zoom: 100%.');
        await page.locator('#zoomIn').press('Enter');
        assert.equal(await page.locator('#zoomStatus').textContent(),'Diagram zoom: 125%.');
        assert.equal(await page.locator('#zoomIn').evaluate(el=>el===document.activeElement),true);
        await page.locator('#zoomOut').press('Space');
        assert.equal(await page.locator('#zoomStatus').textContent(),'Diagram zoom: 100%.');
        for(let i=0;i<10;i++)await page.locator('#zoomIn').press('Enter');
        assert.equal(await page.locator('#zoomStatus').textContent(),'Diagram zoom: 304% (maximum).');
        const capped=await page.locator('#graph').getAttribute('viewBox');
        await page.locator('#zoomIn').press('Space');
        assert.equal(await page.locator('#graph').getAttribute('viewBox'),capped);
        assert.equal(await page.locator('#zoomIn').evaluate(el=>el===document.activeElement),true);
        for(let i=0;i<12;i++)await page.locator('#zoomOut').press('Enter');
        assert.equal(await page.locator('#zoomStatus').textContent(),'Diagram zoom: 54% (minimum).');
        assert.ok(await page.locator('#zoomStatus').evaluate(el=>el.getBoundingClientRect().left>=0&&el.getBoundingClientRect().right<=innerWidth));
        await page.locator('#resetView').press('Enter');
        assert.equal(await page.locator('#zoomStatus').textContent(),'Diagram zoom: 100%.');
        assert.equal(await page.locator('#graph').getAttribute('viewBox'),'0 0 760 520');
        await page.locator('#graph').hover();await page.mouse.wheel(0,100);
        await page.waitForFunction(()=>document.querySelector('#zoomStatus').textContent==='Diagram zoom: 89%.');
        await page.locator('#resetView').click();
        assert.equal(await page.locator('#zoomStatus').textContent(),'Diagram zoom: 100%.');
        assert.equal(new URL(page.url()).hash,caseHash);
        assert.equal(await page.locator('#detail h2').textContent(),title);
        assert.equal(await page.locator('#graph .node').count(),3);
      }
      console.log('PASS: zoom in/out/reset have non-overlapping 44px minimum targets within 320/768/1280px viewports; native diagram zoom status tracks native Enter/Space, wheel, existing minimum/maximum and Reset at 320/768/1280px without moving keyboard focus or changing the case/source cards.');
      for(const forcedColors of ['none','active']) {
        await page.emulateMedia({forcedColors});
        for(const width of [320,768,1280]) {
          await page.setViewportSize({width,height:900});await page.locator('#resetView').click();
          const cards=await diagramMarkup(page),hash=new URL(page.url()).hash,requests=caseRequests;
          for(const [id,other,clicks,status] of [['zoomIn','zoomOut',5,'Diagram zoom: 304% (maximum).'],['zoomOut','zoomIn',9,'Diagram zoom: 54% (minimum).']]) {
            await page.locator('#resetView').click();
            assert.equal(await page.locator('#zoomIn').getAttribute('aria-disabled'),'false');assert.equal(await page.locator('#zoomOut').getAttribute('aria-disabled'),'false');
            const button=page.locator('#'+id);
            for(let i=0;i<clicks;i++)await button.press('Enter');
            assert.equal(await button.getAttribute('aria-disabled'),'true');assert.equal(await page.locator('#'+other).getAttribute('aria-disabled'),'false');
            assert.equal(await button.evaluate(el=>el===document.activeElement&&!el.disabled&&getComputedStyle(el).cursor==='default'&&getComputedStyle(el).borderStyle==='dashed'),true,'unavailable direction stays focused and uses distinct non-busy styling');
            const tree=await cdp.send('Accessibility.getFullAXTree');
            assert.ok(tree.nodes.some(n=>!n.ignored&&n.role?.value==='button'&&n.name?.value===(id==='zoomIn'?'Zoom in':'Zoom out')&&n.properties?.some(p=>p.name==='disabled'&&p.value?.value===true)),'native accessibility tree exposes disabled zoom direction');
            const capped=await page.locator('#graph').getAttribute('viewBox');
            for(const key of ['Enter','Space']) {await button.press(key);assert.equal(await page.locator('#graph').getAttribute('viewBox'),capped);assert.equal(await page.locator('#zoomStatus').textContent(),status)}
            const box=await button.boundingBox();await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
            assert.equal(await page.locator('#graph').getAttribute('viewBox'),capped,'native pointer cannot exceed limit');
            await button.press('Tab');await page.keyboard.press('Shift+Tab');assert.equal(await button.evaluate(el=>el===document.activeElement),true,'unavailable direction remains discoverable by native Tab');
            await page.locator('#'+other).press('Space');assert.equal(await button.getAttribute('aria-disabled'),'false','reverse zoom restores availability');
          }
          await page.locator('#resetView').click();
          await page.locator('#graph').hover();
          for(const [delta,factor,id] of [[-100,.89,'zoomIn'],[100,1.12,'zoomOut']]) {
            for(let i=0;i<20&&(await page.locator('#'+id).getAttribute('aria-disabled'))!=='true';i++) {
              const current=(await readView())[2],expected=Math.max(250,Math.min(1400,current*factor));
              await page.mouse.wheel(0,delta);await page.waitForFunction(w=>Number(document.querySelector('#graph').getAttribute('viewBox').split(' ')[2])===w,expected);
            }
            assert.equal(await page.locator('#'+id).getAttribute('aria-disabled'),'true','native wheel reaches and exposes each limit');
          }
          await page.locator('#resetView').click();assert.equal(await page.locator('#zoomIn').getAttribute('aria-disabled'),'false');assert.equal(await page.locator('#zoomOut').getAttribute('aria-disabled'),'false');
          assert.equal(await diagramMarkup(page),cards);assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests);
        }
      }
      await page.emulateMedia({forcedColors:'none'});
      console.log('PASS: zoom limits expose native disabled semantics without losing Tab focus; Enter/Space/pointer guard caps, reverse zoom/wheel/Reset restore state, and normal/forced-color styling works at 320/768/1280px without evidence/hash/refetch changes.');
      for(const width of [320,768,1280])for(const cardIndex of [0,1]) {
        await page.setViewportSize({width,height:900});await page.locator('#resetView').click();
        const card=page.locator('#graph .node').nth(cardIndex),cards=await diagramMarkup(page),hash=new URL(page.url()).hash;
        await card.press('Enter');assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
        await page.locator('#graph').hover();
        for(let i=0;i<6;i++) {
          await page.mouse.wheel(0,-100);
          await page.waitForFunction(expected=>Math.abs(Number(document.querySelector('#graph').getAttribute('viewBox').split(' ')[2])-expected)<1e-7,760*.89**(i+1));
        }
        const before=await readView(),zoom=await page.locator('#zoomStatus').textContent();
        const rect=await card.locator('rect').first().evaluate(el=>{const r=el.getBBox();return {x:r.x,y:r.y,width:r.width,height:r.height}});
        assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true,'wheel changes the view while inspected details keep keyboard focus');
        if(cardIndex)assert.ok(rect.y+rect.height<before[1],'zoom fixture moves source card entirely outside diagram view');
        await page.keyboard.press('Escape');
        const recovered=await readView();assert.deepEqual(recovered.slice(2),before.slice(2),'return preserves current zoom');
        assert.equal(await page.locator('#zoomStatus').textContent(),zoom);assert.equal(await card.evaluate(el=>el===document.activeElement),true);
        if(cardIndex){assert.ok(Math.abs(recovered[0]+recovered[2]/2-rect.x-rect.width/2)<1e-7);assert.ok(Math.abs(recovered[1]+recovered[3]/2-rect.y-rect.height/2)<1e-7)}
        else assert.deepEqual(recovered,before,'already-visible case card does not recenter the view');
        assert.ok(await card.locator('rect').first().evaluate(el=>{const r=el.getBoundingClientRect(),g=el.closest('svg').getBoundingClientRect();return r.left>=g.left&&r.right<=g.right&&r.top>=g.top&&r.bottom<=g.bottom&&r.top>=0&&r.bottom<=innerHeight}),'returned card is within both diagram and visible page');
        assert.equal(await diagramMarkup(page),cards,'card coordinates/content unchanged');assert.equal(new URL(page.url()).hash,hash);
        await page.keyboard.press('Enter');await page.keyboard.press('Escape');assert.deepEqual(await readView(),recovered,'visible return keeps the recovered view');
        await page.locator('#resetView').click();
      }
      console.log('PASS: after native wheel zoom with details focused, Escape reveals an off-view source card without resetting zoom at 320/768/1280px; visible case cards do not recenter, exact evidence/hash/focus remain, and repeated inspection/return stays stable.');

      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        await page.locator('#resetView').focus();
        await page.keyboard.press('Tab');
        assert.equal(await page.locator('#graph .node').nth(0).evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Tab');
        assert.equal(await page.locator('#graph .node').nth(1).evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('#detail h2').textContent(),'Fixture source A');
        assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
        assert.equal(await page.locator('#detail h2').evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
        await page.keyboard.press('Tab');
        assert.equal(await page.locator('#detail a').evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#graph .node').nth(1).evaluate(el=>el===document.activeElement),true);
        assert.equal(await page.locator('#detail a').getAttribute('href'),'https://records.example/a');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Space');
        assert.equal(await page.locator('#detail h2').textContent(),'Fixture source B');
        assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
        assert.equal(await page.locator('#detail a').getAttribute('href'),'https://records.example/b');
        await page.keyboard.press('Tab');
        assert.equal(await page.locator('#detail a').evaluate(el=>el===document.activeElement),true,'Tab leaves diagram for inspected source link');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#graph .node').nth(2).evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Tab');
        assert.equal(await page.locator('#detail a').evaluate(el=>el===document.activeElement),true);
        assert.equal(await page.locator('#graph .node').count(),3);
      }
      for(const width of [320,768,1280]){
        await page.setViewportSize({width,height:900});
        for(const trigger of ['newCase','newTrail']){
          for(const origin of ['draftTitle','draftNotes','cancelDraft']){
            const stored=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),requests=caseRequests,hash=new URL(page.url()).hash,view=await page.locator('#graph').getAttribute('viewBox');
            await page.locator('#'+trigger).press('Enter');await page.locator('#draftTitle').fill('Unfinished Escape fixture');await page.locator('#draftRelated').fill('Case #1');await page.locator('#draftUrl').fill('https://records.example/unfinished');await page.locator('#draftNotes').fill('Keep multiline notes\nfor later editing');
            assert.ok(await page.locator('#draftCloseHelp').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'draft exit hint wraps');
            await page.locator('#'+origin).focus();
            for(const modifier of [{altKey:true},{ctrlKey:true},{metaKey:true},{shiftKey:true},{isComposing:true}]){
              assert.equal(await page.locator('#'+origin).evaluate((el,modifier)=>{const e=new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true,...modifier});el.dispatchEvent(e);return e.defaultPrevented},modifier),false);
              assert.equal(await page.locator('#draftForm').isVisible(),true,'modified/composing Escape keeps editor open');
            }
            await page.keyboard.press('Escape');assert.equal(await page.locator('#draftForm').isVisible(),false);
            assert.equal(await page.locator('#'+trigger).evaluate(el=>el===document.activeElement),true,'Escape restores matching Add focus');
            assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),stored);assert.equal(caseRequests,requests);assert.equal(new URL(page.url()).hash,hash);assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);
            await page.keyboard.press('Enter');assert.equal(await page.locator('#draftTitle').inputValue(),'Unfinished Escape fixture');assert.equal(await page.locator('#draftRelated').inputValue(),'Case #1');assert.equal(await page.locator('#draftUrl').inputValue(),'https://records.example/unfinished');assert.equal(await page.locator('#draftNotes').inputValue(),'Keep multiline notes\nfor later editing');
            await page.locator('#draftForm').evaluate(el=>el.reset());await page.locator('#cancelDraft').click();
          }
        }
      }
      console.log('PASS: native Escape from Title/Notes/Cancel closes both inline draft types at 320/768/1280px, restores matching Add focus and reopening preserves all unfinished fields without saving/refetching/view changes; modifier/composition guards and wrapping hint pass.');
      assert.equal(await page.locator('#draftForm').isVisible(),false,'draft form starts hidden');
      assert.equal(await page.getByRole('textbox',{name:'Title (required)',exact:true}).count(),0,'closed form is outside accessible controls');
      const contribution=page.getByRole('region',{name:'Add to your investigation',exact:true});
      async function expectDraftExpansion(expanded){
        assert.equal(await page.locator('#draftForm').isVisible(),expanded);
        assert.equal(await page.locator('#draftForm').count(),1);
        const {nodes}=await cdp.send('Accessibility.getFullAXTree');
        for(const [id,name] of [['newCase','+ Add case draft'],['newTrail','+ Add paper trail draft']]) {
          const button=page.getByRole('button',{name,exact:true});
          assert.equal(await button.getAttribute('aria-controls'),'draftForm');
          assert.equal(await button.getAttribute('aria-expanded'),String(expanded));
          assert.ok(nodes.some(n=>!n.ignored&&n.role?.value==='button'&&n.name?.value===name&&n.properties?.some(p=>p.name==='expanded'&&p.value?.value===expanded)),'native AX expanded state matches shared editor visibility for '+id);
        }
      }
      await expectDraftExpansion(false);
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        await page.locator('#newCase').press('Enter');await expectDraftExpansion(true);
        await page.locator('#draftTitle').fill('Shared editor state fixture');
        await page.locator('#newTrail').press('Space');await expectDraftExpansion(true);
        assert.equal(await page.locator('#formHeading').textContent(),'New paper trail draft');
        assert.equal(await page.locator('#draftTitle').inputValue(),'Shared editor state fixture');
        assert.equal(await page.locator('#draftTitle').evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Escape');await expectDraftExpansion(false);
        assert.equal(await page.locator('#newTrail').evaluate(el=>el===document.activeElement),true);
        await page.locator('#newCase').press('Enter');await expectDraftExpansion(true);
        await page.locator('#cancelDraft').press('Space');await expectDraftExpansion(false);
        assert.equal(await page.evaluate(()=>localStorage.length),0,'editor state changes do not save draft data');
      }
      async function expectContributionRegion(){
        const {nodes}=await cdp.send('Accessibility.getFullAXTree');
        assert.equal(nodes.filter(n=>!n.ignored&&n.role?.value==='region'&&n.name?.value==='Add to your investigation').length,1,'native AX exposes one named contribution region');
        assert.equal(await contribution.getAttribute('id'),'contribute');
        assert.equal(await page.locator('#contributeHeading').count(),1);
        assert.equal(await contribution.getByRole('heading',{name:'Add to your investigation',level:2,exact:true}).count(),1,'landmark uses the existing visible section heading');
        assert.equal(await contribution.evaluate(el=>el.tabIndex),-1,'region adds no Tab stop');
      }
      await expectContributionRegion();
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        for(const [trigger,title,required] of [['newCase','New case draft',false],['newTrail','New paper trail draft',true]]) {
          await contribution.locator('#'+trigger).focus();await page.keyboard.press('Enter');
          await expectContributionRegion();
          await expectDraftExpansion(true);
          assert.equal(await page.locator('#draftForm').isVisible(),true);
          assert.equal(await page.locator('#draftForm').evaluate(el=>getComputedStyle(el).display),'grid');
          const actionBoxes=await page.locator('#contribute button:visible').evaluateAll(es=>es.map(el=>({...el.getBoundingClientRect().toJSON(),overflow:el.scrollWidth>el.clientWidth})));
          for(let i=0;i<actionBoxes.length;i++){const r=actionBoxes[i];assert.ok(r.width>=44&&r.height>=44&&r.left>=0&&r.right<=width&&!r.overflow,'visible contribution actions have wrapping 44px targets within the viewport');for(let j=0;j<i;j++){const q=actionBoxes[j];assert.ok(r.left>=q.right||r.right<=q.left||r.top>=q.bottom||r.bottom<=q.top,'contribution action targets do not overlap')}}
          assert.equal(await page.locator('#formHeading').textContent(),title);
          assert.equal(await page.locator('#draftTitle').evaluate(el=>el===document.activeElement),true);
          assert.equal(await page.locator('#draftUrl').evaluate(el=>el.required),required);
          assert.equal(await page.getByRole('textbox',{name:'Title (required)',exact:true}).evaluate(el=>el.required),true);
          assert.equal(await page.getByRole('textbox',{name:'Original source URL '+(required?'(required)':'(optional)'),exact:true}).evaluate(el=>el.required),required);
          assert.equal(await page.getByRole('textbox',{name:'Related case (optional)',exact:true}).evaluate(el=>el.required),false);
          assert.equal(await page.getByRole('textbox',{name:'What does this evidence show? (optional)',exact:true}).evaluate(el=>el.required),false);
          assert.ok(await page.locator('#draftForm label').evaluateAll(els=>els.every(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&el.scrollWidth<=el.clientWidth})),'all requirement labels wrap within the viewport');
          await page.locator('#draftTitle').fill('Unsaved fixture');
          await page.locator('#cancelDraft').focus();await page.keyboard.press('Enter');
          await expectDraftExpansion(false);
          assert.equal(await page.locator('#draftForm').isVisible(),false);
          assert.equal(await page.getByRole('textbox',{name:'Title (required)',exact:true}).count(),0);
          assert.equal(await page.locator('#'+trigger).evaluate(el=>el===document.activeElement),true);
          assert.equal(await page.evaluate(()=>localStorage.length),0,'Cancel does not save a draft');
          const add=page.locator('#'+trigger),target=await add.boundingBox();await add.click({position:{x:target.width/2,y:target.height-3}});assert.equal(await page.locator('#draftForm').isVisible(),true,'lower-edge pointer activation opens the draft form');assert.equal(await page.locator('#draftTitle').evaluate(el=>el===document.activeElement),true);
          await page.locator('#cancelDraft').press('Space');assert.equal(await page.locator('#draftForm').isVisible(),false);assert.equal(await add.evaluate(el=>el===document.activeElement),true);assert.equal(await page.locator('#draftTitle').inputValue(),'Unsaved fixture');assert.equal(await page.evaluate(()=>localStorage.length),0);
        }
      }
      await page.locator('#newCase').click();
      assert.equal(await page.locator('#draftTitle').inputValue(),'Unsaved fixture','Cancel preserves unsubmitted text');
      await page.getByRole('button',{name:'Save private draft',exact:true}).click();
      assert.equal(await page.locator('#draftForm').isVisible(),false);
      assert.equal(await page.locator('#newCase').evaluate(el=>el===document.activeElement),true);
      assert.match(await page.locator('#draftStatus').textContent(),/saved in this browser only/);
      await expectDraftExpansion(false);
      assert.match(await page.locator('#draftList').textContent(),/Unsaved fixture/);
      assert.equal(await page.evaluate(()=>localStorage.length),1);
      await page.locator('#newTrail').click();
      assert.equal(await page.locator('#draftTitle').inputValue(),'');
      await page.locator('#cancelDraft').click();
      console.log('PASS: draft form starts outside layout/accessibility controls; required/optional visible labels match native accessible names and actual field rules at 320/768/1280px; visible contribution actions have non-overlapping 44px targets, lower-edge pointer opening and Enter/Space Cancel retain focus/text without saving at 320/768/1280px; fixture-only successful Save closes and resets the form.');
      await expectContributionRegion();
      console.log('PASS: both draft launchers expose the unique shared form relationship and native AX expanded state at 320/768/1280px; Enter/Space opening, type switching, Escape/Cancel and successful Save synchronize visibility while preserving focus and unfinished text.');
      console.log('PASS: native Chromium exposes one Add to your investigation region from its existing level-two heading before/after both draft types and Save at 320/768/1280px; region-scoped Enter opening and normal Cancel/Tab/focus paths remain available without adding a Tab stop.');
      const draftStorageKey='evidence-atlas-connection-drafts-v1';
      const previousDrafts=await page.evaluate(key=>localStorage.getItem(key),draftStorageKey);
      const multilineNotes='Observation.\n\nUncertainty.\n  Keep  two spaces.\n<em>Plain text, not markup</em>\n'+ 'longrecord'.repeat(45);
      const multilineTitle='Multiline notes <em>fixture</em> '+ 'x'.repeat(140);
      let multilineSaved;
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:draftStorageKey,value:previousDrafts});
        await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
        await page.locator('#newCase').press('Enter');
        await page.locator('#draftTitle').fill(multilineTitle);
        await page.locator('#draftNotes').fill(multilineNotes);
        await page.getByRole('button',{name:'Save private draft',exact:true}).press('Enter');
        assert.equal(await page.locator('#draftForm').isVisible(),false);
        assert.equal(await page.locator('#newCase').evaluate(el=>el===document.activeElement),true);
        multilineSaved=await page.evaluate(key=>localStorage.getItem(key),draftStorageKey);
        assert.equal(JSON.parse(multilineSaved).at(-1).notes,multilineNotes,'Save retains internal newlines, indentation and literal markup');
        for(const reloaded of [false,true]) {
          if(reloaded){await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3)}
          const savedNotes=page.locator('#draftList > div').last().locator('.draft-notes');
          const draftHeading=page.getByRole('heading',{name:'Case: '+multilineTitle,level:4,exact:true});
          assert.equal(await draftHeading.count(),1,'each case draft exposes its exact title as a level-four heading');
          assert.equal(await draftHeading.locator('*').count(),0,'HTML-shaped titles remain plain text');
          assert.ok(await draftHeading.evaluate(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el),p=getComputedStyle(el.parentElement);return el.scrollWidth<=el.clientWidth&&r.left>=0&&r.right<=innerWidth&&s.fontSize===p.fontSize&&s.fontFamily===p.fontFamily&&s.fontWeight==='700'&&s.marginTop==='0px'&&s.marginBottom==='0px'}),'draft heading keeps existing bold body typography and wraps within the viewport');
          const {nodes:draftAX}=await cdp.send('Accessibility.getFullAXTree');
          assert.ok(draftAX.some(n=>!n.ignored&&n.role?.value==='heading'&&n.name?.value==='Case: '+multilineTitle&&n.properties?.some(p=>p.name==='level'&&p.value?.value===4)),'native AX exposes saved draft heading rank and exact name');
          assert.equal(await savedNotes.textContent(),multilineNotes);
          assert.equal(await savedNotes.locator('*').count(),0,'saved notes stay plain text');
          const layout=await savedNotes.evaluate(el=>{
            const lineRect=word=>{const start=el.textContent.indexOf(word),r=document.createRange();r.setStart(el.firstChild,start);r.setEnd(el.firstChild,start+word.length);return r.getBoundingClientRect().toJSON()};
            const first=lineRect('Observation.'),next=lineRect('Uncertainty.');
            const r=el.getBoundingClientRect();return {gap:next.top-first.top,lineHeight:first.height,wrap:getComputedStyle(el).whiteSpace,fits:el.scrollWidth<=el.clientWidth&&r.left>=0&&r.right<=innerWidth,pageFits:document.documentElement.scrollWidth<=innerWidth};
          });
          assert.equal(layout.wrap,'pre-wrap');
          assert.ok(layout.gap>=layout.lineHeight*2,'the saved blank line creates an actual visible gap');
          assert.ok(layout.fits&&layout.pageFits,'long note words wrap without horizontal scrolling');
          assert.equal(await page.evaluate(key=>localStorage.getItem(key),draftStorageKey),multilineSaved,'review and reload never rewrite saved notes');
        }
      }
      const multilineDownload=page.waitForEvent('download');await page.locator('#exportDrafts').press('Enter');const multilineExport=await multilineDownload;
      assert.deepEqual(JSON.parse(await readFile(await multilineExport.path(),'utf8')),{format:'evidence-atlas-drafts-v1',drafts:JSON.parse(multilineSaved)},'export preserves saved multiline notes exactly');
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),draftStorageKey),multilineSaved);
      await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:draftStorageKey,value:previousDrafts});
      await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      console.log('PASS: native Save preserves readable note line breaks, blank lines and indentation at 320/768/1280px before/after reload; long words reflow without horizontal scrolling, literal markup stays text, focus returns to Add case, and export/review preserve saved note bytes.');
      console.log('PASS: native Save/reload expose exact plain-text case draft titles as level-four headings in Chromium AX at 320/768/1280px; long titles reflow with existing bold body typography and no added Tab stop.');
      const draftDestination='https://records.example/draft?record='+ 'x'.repeat(300)+'&id=42#page=7';
      await page.locator('#newTrail').click();
      await page.locator('#draftTitle').fill('Draft destination fixture');
      await page.locator('#draftUrl').fill(draftDestination);
      await page.getByRole('button',{name:'Save private draft',exact:true}).click();
      const safeDrafts=await page.evaluate(key=>localStorage.getItem(key),draftStorageKey);
      const rejectedDraftUrls=['javascript:alert(1)','file:///fixture','data:text/html,fixture','/relative','https://user:password@records.example/private'];
      await page.evaluate(({key,urls})=>{const drafts=JSON.parse(localStorage.getItem(key));urls.forEach((url,i)=>drafts.push({type:'trail',title:'Legacy draft '+i,url}));localStorage.setItem(key,JSON.stringify(drafts))},{key:draftStorageKey,urls:rejectedDraftUrls});
      const legacyDrafts=await page.evaluate(key=>localStorage.getItem(key),draftStorageKey);
      let draftSourceOpens=0;
      const draftSourceRoute=async route=>{assert.equal(route.request().url(),draftDestination.split('#')[0]);draftSourceOpens++;await route.fulfill({contentType:'text/html',body:'<h1>Draft source destination fixture</h1>'})};
      await page.context().route('https://records.example/**',draftSourceRoute);
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});await page.reload();
        await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
        const draftLink=page.locator('#draftList').getByRole('link',{name:'Open draft URL at records.example (opens in new tab)',exact:true});
        assert.equal(await page.locator('#draftList a').count(),1,'unsafe legacy URLs do not become actionable links');
        assert.equal(await draftLink.getAttribute('href'),draftDestination,'draft query and fragment are preserved');
        assert.equal(await draftLink.getAttribute('target'),'_blank');
        assert.equal(await draftLink.getAttribute('rel'),'noopener noreferrer');
        const draftBox=page.locator('#draftList > div').nth(1);
        assert.equal(await draftBox.getByRole('heading',{name:'Paper trail: Draft destination fixture',level:4,exact:true}).count(),1,'paper trail titles share the saved draft heading hierarchy');
        assert.equal(await draftBox.locator('p').last().textContent(),'Draft URL: '+draftDestination);
        assert.ok(await draftBox.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'full draft URL wraps');
        assert.equal(await page.locator('#draftList').getByText('Draft URL cannot be opened: use an absolute HTTP(S) URL without embedded credentials.',{exact:true}).count(),5);
        assert.ok(!(await page.locator('#draftList').textContent()).includes('user:password'),'credentials are not echoed');
        await page.locator('#exportDrafts').focus();await page.keyboard.press('Tab');
        assert.equal(await page.locator('#draftList button').first().evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Tab');
        assert.equal(await draftLink.evaluate(el=>el===document.activeElement),true,'native Tab reaches the explicitly named destination');
        for(const forcedColors of ['none','active']) {
          await page.emulateMedia({forcedColors});
          const target=await draftLink.boundingBox(),del=await draftBox.getByRole('button',{name:/^Delete draft: Draft destination fixture · /}).boundingBox();
          assert.ok(target.width>=44&&target.height>=44,'saved source link has a 44px target');
          assert.ok(target.x>=0&&target.x+target.width<=width,'source target fits the viewport');
          assert.ok(target.x+target.width<=del.x||del.x+del.width<=target.x||target.y+target.height<=del.y||del.y+del.height<=target.y,'source and Delete targets do not overlap');
          assert.ok(await draftLink.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.matches(':focus-visible')&&getComputedStyle(el).outlineStyle==='solid'),'source link wraps and keeps a visible keyboard outline');
        }
        await page.emulateMedia({forcedColors:'none'});
        const sourcePage=page.url(),requests=caseRequests;
        for(const activation of ['keyboard','lower-edge pointer']) {
          const opened=page.waitForEvent('popup');
          if(activation==='keyboard')await draftLink.press('Enter');else {const r=await draftLink.boundingBox();await draftLink.click({position:{x:r.width/2,y:r.height-2}})}
          const popup=await opened;await popup.waitForLoadState('domcontentloaded');
          assert.equal(popup.url(),draftDestination,'source opening retains query and fragment');
          assert.equal(await popup.locator('h1').textContent(),'Draft source destination fixture');
          assert.equal(await popup.evaluate(()=>window.opener),null,'draft source cannot access the opener');
          await popup.close();assert.equal(page.url(),sourcePage);assert.equal(caseRequests,requests);
        }
        assert.equal(await page.evaluate(key=>localStorage.getItem(key),draftStorageKey),legacyDrafts,'preview does not rewrite stored drafts');
      }
      await page.context().unroute('https://records.example/**',draftSourceRoute);assert.equal(draftSourceOpens,6,'only fixture source destinations were opened');
      assert.equal(JSON.parse(safeDrafts).at(-1).url,draftDestination,'normal form Save retains the complete URL');
      await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:draftStorageKey,value:previousDrafts});
      await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      console.log('PASS: private trail form Save and native Tab expose exact host/new-tab draft destinations with query/fragment and wrapping at 320/768/1280px; unsafe/relative/credential legacy URLs are non-actionable without credential echoes or stored-draft rewrites.');
      console.log('PASS: saved draft source links have non-overlapping wrapping 44px targets and visible keyboard outlines in normal/forced colors at 320/768/1280px; Enter and lower-edge pointer open the exact fixture URL in an isolated new tab without changing drafts, case or request count.');
      for(const width of [320,768,1280]) {
        const twins=[{type:'case',title:'Repeated draft title',notes:'Keep first copy',marker:'first'},
          {type:'trail',title:'Repeated draft title',notes:'Delete selected copy',marker:'middle'},
          {type:'case',title:'Repeated draft title',notes:'Keep last copy',marker:'last'}];
        await page.setViewportSize({width,height:900});
        await page.evaluate(({key,drafts})=>localStorage.setItem(key,JSON.stringify(drafts)),{key:draftStorageKey,drafts:twins});
        await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
        const graph=await diagramMarkup(page),view=await page.locator('#graph').getAttribute('viewBox'),hash=new URL(page.url()).hash,requests=caseRequests;
        const expected=['Case draft 1 of 3','Paper trail draft 2 of 3','Case draft 3 of 3'];
        const {nodes:identityAX}=await cdp.send('Accessibility.getFullAXTree');
        for(const context of expected) {
          const name='Delete draft: Repeated draft title · '+context;
          const button=page.getByRole('button',{name,exact:true});assert.equal(await button.count(),1);
          assert.equal(identityAX.filter(n=>!n.ignored&&n.role?.value==='button'&&n.name?.value===name).length,1,'native AX uniquely identifies equal-title delete targets');
          assert.equal(await button.textContent(),'Delete draft','visible action stays at the start of its accessible name');
          const row=button.locator('..');assert.equal(await row.getByText(context,{exact:true}).count(),1,'the same type and current position are visible');
          assert.ok(await row.getByText(context,{exact:true}).evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'position context fits viewport');
        }
        await page.getByRole('button',{name:'Delete draft: Repeated draft title · Case draft 1 of 3',exact:true}).focus();await page.keyboard.press('Tab');
        const middle=page.getByRole('button',{name:'Delete draft: Repeated draft title · Paper trail draft 2 of 3',exact:true});assert.equal(await middle.evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Space');
        assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),draftStorageKey),[twins[0],twins[2]],'Space deletes exactly the distinguished paper-trail copy');
        const next=page.getByRole('button',{name:'Delete draft: Repeated draft title · Case draft 2 of 2',exact:true});assert.equal(await next.evaluate(el=>el===document.activeElement),true,'focus and accessible position update after deletion');
        await page.keyboard.press('Enter');assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),draftStorageKey),[twins[0]]);
        assert.equal(await page.getByRole('button',{name:'Delete draft: Repeated draft title · Case draft 1 of 1',exact:true}).evaluate(el=>el===document.activeElement),true);
        assert.equal(await diagramMarkup(page),graph);assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests);
      }
      await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:draftStorageKey,value:previousDrafts});await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      console.log('PASS: repeated private draft titles expose distinct visible type/position and unique native AX Delete names at 320/768/1280px; native Tab/Space/Enter delete only the selected copy, recompute positions and retain next/previous focus without changing graph/view/hash/public requests.');
      const describedDrafts=[{type:'case',title:'First same-host source',url:'https://records.example/item?id=1#page=2'},
        {type:'trail',title:'Second same-host source',url:'https://records.example/item?id=2&detail='+('long-context-'.repeat(30))+'#page=9'},
        {type:'case',title:'Blocked source description',url:'https://user:secret@records.example/private'}];
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        const bytes=JSON.stringify(describedDrafts);
        await page.evaluate(({key,bytes})=>localStorage.setItem(key,bytes),{key:draftStorageKey,bytes});await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
        const view=await page.locator('#graph').getAttribute('viewBox'),hash=new URL(page.url()).hash,requests=caseRequests;
        const links=page.locator('#draftList .draft-source-link');assert.equal(await links.count(),2);
        const {nodes:linkAX}=await cdp.send('Accessibility.getFullAXTree');
        const nativeLinks=linkAX.filter(n=>!n.ignored&&n.role?.value==='link'&&n.name?.value==='Open draft URL at records.example (opens in new tab)');
        assert.equal(nativeLinks.length,2);
        assert.deepEqual(nativeLinks.map(n=>n.description?.value),describedDrafts.slice(0,2).map(d=>'Draft URL: '+d.url),'native descriptions retain distinct query/fragment destinations for equal-host action names');
        for(let i=0;i<2;i++) {
          const link=links.nth(i),id=await link.getAttribute('aria-describedby');assert.ok(id);
          assert.equal(await page.locator('[id="'+id+'"]').count(),1,'description ID is unique');
          assert.equal(await link.locator('..').locator('[id="'+id+'"]').textContent(),'Draft URL: '+describedDrafts[i].url,'description comes from this row');
          assert.equal(await link.getAttribute('href'),describedDrafts[i].url);assert.equal(await link.getAttribute('rel'),'noopener noreferrer');assert.equal(await link.getAttribute('target'),'_blank');
          assert.ok(await page.locator('[id="'+id+'"]').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'full URL description still wraps visibly');
        }
        await page.locator('#exportDrafts').focus();await page.keyboard.press('Tab');assert.equal(await links.nth(0).evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Tab');assert.match(await page.locator(':focus').getAttribute('aria-label'),/^Delete draft: First same-host source/);
        await page.keyboard.press('Tab');assert.equal(await links.nth(1).evaluate(el=>el===document.activeElement),true,'descriptions add no Tab stops');
        assert.equal(await page.evaluate(key=>localStorage.getItem(key),draftStorageKey),bytes);assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests);assert.doesNotMatch(await page.locator('#draftList').textContent(),/user:secret/);
        await page.getByRole('button',{name:/^Delete draft: First same-host source · /}).press('Enter');
        const remaining=page.locator('#draftList .draft-source-link');assert.equal(await remaining.count(),1);const id=await remaining.getAttribute('aria-describedby');
        assert.equal(await page.locator('[id="'+id+'"]').count(),1);assert.equal(await page.locator('[id="'+id+'"]').textContent(),'Draft URL: '+describedDrafts[1].url,'rerender reconnects the remaining link to its own destination');
      }
      await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:draftStorageKey,value:previousDrafts});await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      console.log('PASS: same-host saved draft links expose distinct complete URL descriptions in native AX at 320/768/1280px, with unique row-scoped IDs, wrapping, exact safe href/new-tab attributes, unchanged Tab order/storage/view/hash/requests; unsafe credentials stay hidden and deletion reconnects the remaining description correctly.');
      const deleteFixtures=[{type:'case',title:'First deletion fixture',notes:'Keep first'},
        {type:'trail',title:'Middle deletion fixture',notes:'Keep middle',url:'https://records.example/keep'},
        {type:'case',title:'Last deletion fixture',notes:'Keep last'}];
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        await page.evaluate(({key,drafts})=>localStorage.setItem(key,JSON.stringify(drafts)),{key:draftStorageKey,drafts:deleteFixtures});
        await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
        const form=await page.locator('#draftForm').getAttribute('hidden');
        const firstDelete=page.getByRole('button',{name:/^Delete draft: First deletion fixture · /});
        await firstDelete.focus();await page.keyboard.press('Enter');
        const middleDelete=page.getByRole('button',{name:/^Delete draft: Middle deletion fixture · /});
        assert.equal(await middleDelete.evaluate(el=>el===document.activeElement),true,'deleting the first row focuses the next draft');
        assert.equal(await middleDelete.evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
        assert.equal(await page.locator('#draftStatus').textContent(),'Draft deleted from this browser. 2 private drafts remain.');
        assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),draftStorageKey),deleteFixtures.slice(1),'only the activated draft is removed');
        const lastDelete=page.getByRole('button',{name:/^Delete draft: Last deletion fixture · /});
        await lastDelete.focus();await page.keyboard.press('Space');
        assert.equal(await middleDelete.evaluate(el=>el===document.activeElement),true,'deleting the last row focuses the previous draft');
        assert.equal(await page.locator('#draftStatus').textContent(),'Draft deleted from this browser. 1 private draft remains.');
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('#newCase').evaluate(el=>el===document.activeElement),true,'deleting the final draft reaches Add case');
        assert.equal(await page.locator('#draftList button').count(),0);
        assert.match(await page.locator('#draftList').textContent(),/No private drafts saved yet/);
        assert.equal(await page.locator('#draftStatus').textContent(),'Draft deleted from this browser. 0 private drafts remain.');
        assert.equal(await page.locator('#draftForm').getAttribute('hidden'),form,'deletion does not open the contribution form');
        assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),draftStorageKey),[]);
        await page.keyboard.press('Tab');
        assert.equal(await page.locator('#newTrail').evaluate(el=>el===document.activeElement),true,'Tab continues normally after deleting the final draft');
      }
      await page.evaluate(({key,drafts})=>localStorage.setItem(key,JSON.stringify(drafts)),{key:draftStorageKey,drafts:deleteFixtures});
      await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      await page.evaluate(()=>{window.fixtureSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new DOMException('Fixture storage blocked','QuotaExceededError')}});
      const blockedDelete=page.getByRole('button',{name:/^Delete draft: Middle deletion fixture · /});
      await blockedDelete.focus();await page.keyboard.press('Enter');
      assert.equal(await blockedDelete.evaluate(el=>el===document.activeElement),true,'storage failure retains focus on the existing control');
      assert.equal(await page.locator('#draftList button').count(),3);
      assert.equal(await page.locator('#draftStatus').textContent(),'Could not delete draft. Browser storage unavailable; your draft remains listed.');
      assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),draftStorageKey),deleteFixtures,'failed delete preserves every draft');
      await page.evaluate(({key,value})=>{Storage.prototype.setItem=window.fixtureSetItem;delete window.fixtureSetItem;localStorage.setItem(key,value)},{key:draftStorageKey,value:previousDrafts});
      await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      const writer=await page.context().newPage();
      await writer.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Isolated storage writer fixture</title>'}));
      await writer.goto('https://classic.example/storage-writer-fixture');
      const changedLists=[
        [{type:'case',title:'Other tab addition',custom:{preserve:true}},...deleteFixtures],
        deleteFixtures.slice(1),[...deleteFixtures].reverse(),
        deleteFixtures.map((d,i)=>i===1?{...d,notes:'Other tab edit',custom:{preserve:true}}:d)
      ];
      for(const width of [320,768,1280])for(const [index,changed] of changedLists.entries()) {
        await page.setViewportSize({width,height:900});
        await page.evaluate(({key,drafts})=>localStorage.setItem(key,JSON.stringify(drafts)),{key:draftStorageKey,drafts:deleteFixtures});
        await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
        await page.locator('#newCase').click();await page.locator('#draftTitle').fill('Keep unfinished stale-delete title');await page.locator('#draftNotes').fill('Keep unfinished stale-delete notes');
        const graph=await diagramMarkup(page),view=await page.locator('#graph').getAttribute('viewBox'),hash=new URL(page.url()).hash,requests=caseRequests;
        const bytes=JSON.stringify(changed);
        await writer.evaluate(({key,bytes})=>localStorage.setItem(key,bytes),{key:draftStorageKey,bytes});
        const stale=page.getByRole('button',{name:/^Delete draft: Middle deletion fixture · /});
        await stale.press(index%2?'Space':'Enter');
        assert.equal(await page.evaluate(key=>localStorage.getItem(key),draftStorageKey),bytes,'stale row action preserves exact newer storage bytes');
        assert.equal(await page.locator('#draftList button').count(),changed.length,'newer list is rendered for review');
        assert.equal(await page.locator('#draftStatus').textContent(),'Saved drafts changed since this list was shown. Nothing was deleted. Review the refreshed list before deleting.');
        assert.equal(await page.locator('#exportDrafts').evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,'stale control removal gives a stable visible keyboard focus destination');
        assert.ok(await page.locator('#draftStatus').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'refresh guidance wraps');
        assert.equal(await page.locator('#draftTitle').inputValue(),'Keep unfinished stale-delete title');assert.equal(await page.locator('#draftNotes').inputValue(),'Keep unfinished stale-delete notes');
        assert.equal(await diagramMarkup(page),graph);assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests);
        await page.getByRole('button',{name:/^Delete draft: Middle deletion fixture · /}).press('Enter');
        assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),draftStorageKey),changed.filter(d=>d.title!=='Middle deletion fixture'),'reviewed fresh action removes only intended draft and retains newer metadata');
      }
      await writer.close();
      await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:draftStorageKey,value:previousDrafts});await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      console.log('PASS: actual same-origin second-tab additions, removal, reordering and edits reject stale Enter/Space deletion at 320/768/1280px; exact newer bytes survive, refreshed rows/status and visible Export focus replace the stale control, unfinished text/graph/view/hash/requests remain, and a fresh reviewed delete removes only the intended row.');
      console.log('PASS: native Enter/Space draft deletion retains named next/previous focus and visible outline at 320/768/1280px; last removal focuses Add case with normal Tab continuation and accurate status; storage failure preserves all drafts, row controls and focus without page errors.');
      const exportBefore=await page.evaluate(key=>localStorage.getItem(key),draftStorageKey);let emptyExportDownloads=0;const trackEmptyExport=()=>emptyExportDownloads++;page.on('download',trackEmptyExport);
      for(const width of [320,768,1280])for(const raw of [null,'[]']) {
        await page.setViewportSize({width,height:900});await page.evaluate(({key,raw})=>raw===null?localStorage.removeItem(key):localStorage.setItem(key,raw),{key:draftStorageKey,raw});await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
        await page.locator('#newCase').click();await page.locator('#draftTitle').fill('Unfinished export fixture');await page.locator('#draftNotes').fill('Retain unfinished notes');
        const requests=caseRequests,hash=new URL(page.url()).hash;
        for(const key of ['Enter','Space']) {
          await page.getByRole('button',{name:'Export my drafts',exact:true}).press(key);
          assert.equal(await page.locator('#draftStatus').textContent(),'No saved drafts to export. Add and save a private draft first; unfinished form text is not included.');assert.equal(await page.locator('#draftStatus').getAttribute('role'),'status');
          assert.ok(await page.locator('#draftStatus').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth));
          assert.equal(await page.locator('#exportDrafts').evaluate(el=>el===document.activeElement),true);
          assert.equal(await page.locator('#draftTitle').inputValue(),'Unfinished export fixture');assert.equal(await page.locator('#draftNotes').inputValue(),'Retain unfinished notes');assert.equal(await page.locator('#draftForm').isVisible(),true);
          assert.equal(await page.evaluate(k=>localStorage.getItem(k),draftStorageKey),raw);assert.equal(caseRequests,requests);assert.equal(new URL(page.url()).hash,hash);
        }
      }
      assert.equal(emptyExportDownloads,0,'missing/empty storage never downloads an empty archive');
      await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:draftStorageKey,value:exportBefore});await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      const exportDownload=page.waitForEvent('download');await page.locator('#exportDrafts').press('Space');const exported=await exportDownload;
      assert.deepEqual(JSON.parse(await readFile(await exported.path(),'utf8')),{format:'evidence-atlas-drafts-v1',drafts:JSON.parse(exportBefore)});assert.equal(exported.suggestedFilename(),'evidence-atlas-drafts.json');
      assert.equal(await page.locator('#draftStatus').textContent(),'Private draft export download requested. Submission and publication require review.');assert.equal(await page.evaluate(k=>localStorage.getItem(k),draftStorageKey),exportBefore);page.off('download',trackEmptyExport);
      console.log('PASS: empty/missing draft exports show wrapping status guidance and retain native Enter/Space focus, unfinished form text, stored bytes, case and request count at 320/768/1280px without downloads; populated export retains exact archive bytes/filename and reports download requested.');
      let draftDownloads=0;page.on('download',()=>draftDownloads++);
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        const requests=caseRequests;
        await page.evaluate(key=>{window.fixtureGetItem=Storage.prototype.getItem;Storage.prototype.getItem=function(k){if(k===key)throw new DOMException('Fixture blocked read','SecurityError');return window.fixtureGetItem.call(this,k)}},draftStorageKey);
        await page.locator('#exportDrafts').press('Enter');
        assert.equal(await page.locator('#exportDrafts').isDisabled(),true,'unreadable drafts cannot be exported as an empty archive');
        assert.match(await page.locator('#draftList').textContent(),/Saved drafts cannot be read/);
        assert.doesNotMatch(await page.locator('#draftList').textContent(),/No private drafts saved yet/);
        assert.equal(await page.locator('#retryDrafts').evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('#retryDrafts').evaluate(el=>el===document.activeElement),true,'failed retry keeps a live retry control focused');
        await page.locator('#newCase').click();await page.locator('#draftTitle').fill('Preserve unreadable-store draft');
        await page.getByRole('button',{name:'Save private draft',exact:true}).click();
        assert.equal(await page.locator('#draftForm').isVisible(),true);
        assert.equal(await page.locator('#draftTitle').inputValue(),'Preserve unreadable-store draft');
        assert.equal(await page.evaluate(key=>window.fixtureGetItem.call(localStorage,key),draftStorageKey),previousDrafts,'blocked read cannot overwrite existing stored drafts');
        await page.evaluate(()=>{Storage.prototype.getItem=window.fixtureGetItem;delete window.fixtureGetItem});
        await page.locator('#retryDrafts').press('Enter');
        assert.equal(await page.locator('#exportDrafts').isDisabled(),false);
        assert.equal(await page.locator('#exportDrafts').evaluate(el=>el===document.activeElement),true);
        assert.equal(await page.locator('#draftStatus').textContent(),'Saved drafts are available again.');
        assert.match(await page.locator('#draftList').textContent(),/Unsaved fixture/);
        assert.equal(await page.locator('#draftTitle').inputValue(),'Preserve unreadable-store draft');
        assert.equal(caseRequests,requests,'draft retry does not reload public data or the page');
        await page.locator('#cancelDraft').click();
        for(const unreadable of ['', '{broken','{"unexpected":"object"}','[null]','[7]','["text"]','[[]]','[{}]','[{"title":7}]','[{"title":"Fixture","notes":{}}]','[{"title":"Fixture","related":[]}]','[{"title":"Fixture","url":{}}]','[{"title":"Keep valid entry"},null]']) {
          await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:draftStorageKey,value:unreadable});
          await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
          assert.equal(await page.locator('#exportDrafts').isDisabled(),true);
          assert.match(await page.locator('#draftList').textContent(),/Saved drafts cannot be read/);
          assert.equal(await page.locator('#search').isEnabled(),true,'malformed private entries do not block public investigation startup');
          assert.equal(await page.locator('#draftList .draft-title').count(),0,'a malformed store is not shown as a partial or empty saved list');
          await page.locator('#retryDrafts').press('Enter');
          assert.equal(await page.locator('#retryDrafts').evaluate(el=>el===document.activeElement),true,'failed retry retains recovery focus');
          assert.equal(await page.evaluate(key=>localStorage.getItem(key),draftStorageKey),unreadable,'failed retry preserves the entire raw store');
          await page.locator('#newCase').click();await page.locator('#draftTitle').fill('Do not overwrite unreadable JSON');
          await page.getByRole('button',{name:'Save private draft',exact:true}).click();
          assert.equal(await page.evaluate(key=>localStorage.getItem(key),draftStorageKey),unreadable);
          assert.equal(await page.locator('#draftTitle').inputValue(),'Do not overwrite unreadable JSON');
          await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:draftStorageKey,value:previousDrafts});
          await page.locator('#retryDrafts').press('Space');
          assert.equal(await page.locator('#exportDrafts').isDisabled(),false);
          assert.equal(await page.locator('#exportDrafts').evaluate(el=>el===document.activeElement),true);
          assert.match(await page.locator('#draftList').textContent(),/Unsaved fixture/);
          await page.locator('#cancelDraft').click();
        }
      }
      assert.equal(draftDownloads,0,'failed reads never produce a download');
      const legacyDraftBytes='[{"title":"Legacy optional fields fixture","notes":null,"related":null,"url":null,"future":{"tag":"keep"}}]';
      await page.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:draftStorageKey,raw:legacyDraftBytes});
      await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      assert.equal(await page.getByRole('heading',{name:'Case: Legacy optional fields fixture',level:4,exact:true}).count(),1);
      assert.equal(await page.locator('#exportDrafts').isDisabled(),false);
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),draftStorageKey),legacyDraftBytes,'missing type, null optional text and unknown metadata remain readable without rewriting');
      await page.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:draftStorageKey,raw:previousDrafts});
      await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      console.log('PASS: blocked draft reads, invalid JSON and non-array storage show unavailable rather than empty at 320/768/1280px; export is withheld, Save cannot overwrite bytes, Retry preserves text/focus and recovers existing drafts without public refetch or empty downloads.');
      console.log('PASS: malformed draft-array entries and mixed valid/invalid stores show recovery without blocking public startup at 320/768/1280px; failed Retry and Save preserve raw bytes/text, export stays disabled, and repaired stores recover with native focus; legacy optional/null fields and unknown metadata remain readable unchanged.');
      for(const width of [320,768,1280])for(const [trigger,type] of [['newCase','case'],['newTrail','trail']]) {
        await page.setViewportSize({width,height:900});
        const before=await page.evaluate(key=>localStorage.getItem(key),draftStorageKey),requests=caseRequests,hash=new URL(page.url()).hash;
        assert.equal(await page.locator('#downloadUnsavedDraft').isVisible(),false);
        await page.locator('#'+trigger).click();
        await page.locator('#draftTitle').fill('Unsaved recovery fixture');await page.locator('#draftRelated').fill('Case #1');
        await page.locator('#draftUrl').fill('https://records.example/unsaved?version=1#notes');await page.locator('#draftNotes').fill('Original recovery notes');
        await page.evaluate(()=>{window.fixtureSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new DOMException('Fixture write quota','QuotaExceededError')}});
        await page.getByRole('button',{name:'Save private draft',exact:true}).press('Enter');
        assert.equal(await page.locator('#draftForm').isVisible(),true);assert.equal(await page.locator('#downloadUnsavedDraft').isVisible(),true);
        assert.equal(await page.evaluate(key=>localStorage.getItem(key),draftStorageKey),before);
        await page.locator('#draftTitle').fill('Edited recovery fixture');await page.locator('#draftNotes').fill('Updated notes after failed Save');
        const recovery=page.getByRole('button',{name:'Download unsaved draft',exact:true});
        assert.ok(await recovery.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth&&el.scrollWidth<=el.clientWidth}),'unsaved recovery has a wrapping 44px target at phone/tablet/desktop widths');
        const downloadCount=draftDownloads;
        for(const unsupported of ['file:///fixture','https://user:password@records.example/private']) {
          await page.locator('#draftUrl').fill(unsupported);await recovery.press('Enter');
          assert.equal(draftDownloads,downloadCount,'backup download also rejects unsupported source destinations');
          assert.equal(await page.locator('#draftUrl').evaluate(el=>el===document.activeElement),true);
          assert.equal(await page.locator('#draftUrlError').textContent(),'Use an absolute HTTP(S) source URL without embedded credentials.');
          assert.equal(await page.evaluate(key=>localStorage.getItem(key),draftStorageKey),before);
        }
        await page.locator('#draftUrl').fill('https://records.example/unsaved?version=1#notes');
        await page.locator('#draftTitle').fill('   ');await recovery.press('Enter');
        assert.equal(draftDownloads,downloadCount);assert.equal(await page.locator('#draftTitle').getAttribute('aria-invalid'),'true');
        await page.locator('#draftTitle').fill('Edited recovery fixture');
        if(type==='trail') {
          await page.locator('#draftUrl').fill('');await recovery.press('Enter');
          assert.equal(draftDownloads,downloadCount);assert.equal(await page.locator('#draftUrl').evaluate(el=>el===document.activeElement),true);
          await page.locator('#draftUrl').fill('https://records.example/unsaved?version=1#notes');
        }
        const pending=page.waitForEvent('download');await recovery.press('Enter');const download=await pending;
        assert.equal(download.suggestedFilename(),'evidence-atlas-unsaved-draft.json');
        const data=JSON.parse(await readFile(await download.path(),'utf8'));
        assert.equal(data.format,'evidence-atlas-drafts-v1');assert.equal(data.drafts.length,1,'recovery downloads only current form, not saved drafts');
        const d=data.drafts[0];assert.equal(d.type,type);assert.equal(d.title,'Edited recovery fixture');assert.equal(d.related,'Case #1');assert.equal(d.url,'https://records.example/unsaved?version=1#notes');assert.equal(d.notes,'Updated notes after failed Save');assert.equal(d.review_status,'unsubmitted');assert.ok(Number.isFinite(Date.parse(d.created_at)));
        assert.equal(await recovery.evaluate(el=>el===document.activeElement),true);assert.equal(await page.locator('#draftForm').isVisible(),true);
        assert.equal(await page.locator('#draftNotes').inputValue(),d.notes);assert.equal(await page.evaluate(key=>localStorage.getItem(key),draftStorageKey),before);
        assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests,'recovery does not refetch or publish');
        assert.match(await page.locator('#draftStatus').textContent(),/not saved in this browser or published/);
        await page.evaluate(()=>{Storage.prototype.setItem=window.fixtureSetItem;delete window.fixtureSetItem});
        await page.getByRole('button',{name:'Save private draft',exact:true}).press('Enter');
        assert.equal(await page.locator('#draftForm').isVisible(),false);assert.equal(await recovery.isVisible(),false);
        assert.equal(await page.locator('#'+trigger).evaluate(el=>el===document.activeElement),true);
        const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),draftStorageKey);assert.equal(saved.length,JSON.parse(before).length+1);assert.equal(saved.at(-1).title,d.title);
        await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:draftStorageKey,value:before});await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      }
      console.log('PASS: failed Save exposes keyboard unsaved-draft download at 320/768/1280px for case/trail forms; parsed JSON contains current edited fields only, with unchanged stored bytes/form/focus/case and no public requests; later successful Save hides recovery and returns focus.');
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        for(const [trigger,type] of [['newCase','case'],['newTrail','trail']]) for(const title of ['', '   ']) {
          await page.locator('#'+trigger).click();
          assert.equal(await page.locator('#draftTitle').getAttribute('aria-invalid'),null,'required title is not marked invalid before submission');
          await page.locator('#draftTitle').fill(title);
          await page.locator('#draftUrl').fill('https://records.example/title-check?id=42#page=7');
          await page.locator('#draftRelated').fill('Keep related context');
          await page.locator('#draftNotes').fill('Keep unfinished evidence notes');
          const before=await page.evaluate(key=>localStorage.getItem(key),draftStorageKey);
          await page.getByRole('button',{name:'Save private draft',exact:true}).press('Enter');
          assert.equal(await page.locator('#draftTitle').evaluate(el=>el===document.activeElement),true,'blank-title rejection focuses the labeled field');
          assert.equal(await page.locator('#draftTitle').getAttribute('aria-invalid'),'true');
          assert.equal(await page.locator('#draftTitle').getAttribute('aria-describedby'),'draftTitleCount draftTitleError');
          assert.equal(await page.locator('#draftTitleError').isVisible(),true);
          assert.equal(await page.locator('#draftTitle').evaluate(el=>el.validationMessage),'Enter a title with at least one non-space character.');
          assert.ok(await page.locator('#draftTitleError').evaluate(el=>{const r=el.getBoundingClientRect();return r.right<=innerWidth&&el.scrollWidth<=el.clientWidth}),'specific error fits the viewport');
          await page.locator('#draftTitle').press('Tab');assert.equal(await page.locator('#draftTitleError').isVisible(),true,'title feedback persists after leaving the field');
          assert.equal(await page.locator('#draftNotes').inputValue(),'Keep unfinished evidence notes');
          assert.equal(await page.locator('#draftRelated').inputValue(),'Keep related context');
          assert.equal(await page.evaluate(key=>localStorage.getItem(key),draftStorageKey),before,'invalid submission does not save');
          await page.locator('#draftTitle').fill('  Corrected title fixture  ');
          assert.equal(await page.locator('#draftTitle').getAttribute('aria-invalid'),null);
          assert.equal(await page.locator('#draftTitle').getAttribute('aria-describedby'),'draftTitleCount');
          assert.equal(await page.locator('#draftTitleError').isVisible(),false);
          assert.equal(await page.locator('#draftTitle').evaluate(el=>el.validationMessage),'','editing clears stale custom validity');
          await page.getByRole('button',{name:'Save private draft',exact:true}).press('Space');
          assert.equal(await page.locator('#draftForm').isVisible(),false);
          assert.equal(await page.locator('#'+trigger).evaluate(el=>el===document.activeElement),true);
          const stored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),draftStorageKey);
          assert.equal(stored.length,JSON.parse(before).length+1);
          assert.equal(stored.at(-1).type,type);assert.equal(stored.at(-1).title,'Corrected title fixture');
          assert.equal(stored.at(-1).notes,'Keep unfinished evidence notes');
          assert.equal(stored.at(-1).related,'Keep related context');
          assert.equal(stored.at(-1).url,'https://records.example/title-check?id=42#page=7');
          assert.equal(await page.locator('#draftTitleError').isVisible(),false,'successful reset clears error state');
          assert.equal(await page.locator('#draftTitleCount').textContent(),'Length: 0 / 180.','successful save resets title length feedback');
          await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:draftStorageKey,value:before});
          await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
        }
      }
      console.log('PASS: native Enter rejects empty and whitespace-only case/trail titles with a visible linked error and field focus at 320/768/1280px without saving or losing notes/context; editing clears custom validity and Space saves exactly one corrected draft with normal reset/focus return.');
      for(const width of [320,768,1280])for(const trigger of ['newCase','newTrail']) {
        await page.setViewportSize({width,height:900});await page.locator('#'+trigger).click();
        await page.locator('#draftTitle').fill('URL feedback fixture');await page.locator('#draftNotes').fill('Keep URL repair notes');await page.locator('#draftRelated').fill('Keep related record');
        const field=page.getByRole('textbox',{name:'Original source URL '+(trigger==='newTrail'?'(required)':'(optional)'),exact:true}),before=await page.evaluate(key=>localStorage.getItem(key),draftStorageKey),requests=caseRequests;
        assert.equal(await field.getAttribute('aria-describedby'),'draftUrlHelp');assert.equal(await page.locator('#draftUrlError').isVisible(),false);
        const unsupported=['javascript:alert(1)','data:text/html,fixture','file:///fixture','mailto:fixture@example.org','https://user:password@records.example/private'];
        for(const value of [...(trigger==='newTrail'?['']:[]),'not-a-url','/relative-record',...unsupported]) {
          await field.fill(value);await page.getByRole('button',{name:'Save private draft',exact:true}).press('Enter');
          const message=unsupported.includes(value)?'Use an absolute HTTP(S) source URL without embedded credentials.':value?'Enter a complete URL, such as https://example.org/record.':'Enter the original source URL for this paper trail.';
          assert.equal(await field.evaluate(el=>el===document.activeElement),true,'native validation focuses the existing invalid URL field');
          assert.equal(await field.getAttribute('aria-invalid'),'true');assert.equal(await field.getAttribute('aria-describedby'),'draftUrlHelp draftUrlError');
          assert.equal(await page.locator('#draftUrlError').textContent(),message);assert.equal(await page.locator('#draftUrlError').isVisible(),true);assert.equal(await field.evaluate(el=>el.validationMessage),message);
          assert.ok(await page.locator('#draftUrlError').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'persistent URL feedback wraps');
          await field.press('Tab');assert.equal(await page.locator('#draftUrlError').isVisible(),true,'error remains after browser popup/focus leaves');
          assert.equal(await page.locator('#draftTitle').inputValue(),'URL feedback fixture');assert.equal(await page.locator('#draftNotes').inputValue(),'Keep URL repair notes');assert.equal(await page.locator('#draftRelated').inputValue(),'Keep related record');
          assert.equal(await page.evaluate(key=>localStorage.getItem(key),draftStorageKey),before,'invalid URL cannot save a draft');
          assert.ok(!(await page.locator('#draftUrlError').textContent()).includes('user:password'),'guidance does not echo embedded credentials');
        }
        const destination=(trigger==='newCase'?'http:':'https:')+'//records.example/repaired?id=42#page=8';await field.fill(destination);
        assert.equal(await field.getAttribute('aria-invalid'),null);assert.equal(await field.getAttribute('aria-describedby'),'draftUrlHelp');assert.equal(await page.locator('#draftUrlError').isVisible(),false);assert.equal(await field.evaluate(el=>el.validationMessage),'');
        await page.getByRole('button',{name:'Save private draft',exact:true}).press('Space');
        const stored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),draftStorageKey);
        assert.equal(stored.length,JSON.parse(before).length+1);assert.equal(stored.at(-1).url,destination);assert.equal(stored.at(-1).notes,'Keep URL repair notes');assert.equal(await page.locator('#draftForm').isVisible(),false);
        assert.equal(await page.locator('#draftUrlError').isVisible(),false);assert.equal(await page.locator('#draftUrl').getAttribute('aria-describedby'),'draftUrlHelp');assert.equal(caseRequests,requests);
        await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:draftStorageKey,value:before});await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      }
      await page.locator('#newTrail').click();await page.locator('#draftTitle').fill('Optional URL mode fixture');await page.getByRole('button',{name:'Save private draft',exact:true}).press('Enter');
      assert.equal(await page.locator('#draftUrl').getAttribute('aria-invalid'),'true');
      await page.locator('#newCase').click();assert.equal(await page.locator('#draftUrl').getAttribute('aria-invalid'),null);assert.equal(await page.locator('#draftUrl').evaluate(el=>el.validity.valid&&!el.required),true,'switch to optional case URL clears obsolete required error');
      await page.locator('#draftForm').evaluate(el=>el.reset());await page.locator('#cancelDraft').click();
      console.log('PASS: native missing/malformed URL validation has persistent linked inline feedback at 320/768/1280px for case/trail forms, preserves notes/context/storage, clears on editing/reset/mode switch and saves an exact corrected query/fragment via Space without public requests.');
      console.log('PASS: new case/trail Save rejects non-HTTP(S) and credential-bearing source URLs with linked inline guidance and URL focus at 320/768/1280px; backup download uses the same guard, editing clears errors, corrected query/fragment saves exactly, and existing stored legacy drafts remain unchanged.');
      await page.locator('#search').focus();
      await page.locator('#graph .node').nth(1).click();
      assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),false,'pointer inspection does not focus heading');
      const prior=await page.locator('#detail h2').textContent();
      await page.locator('#graph .node').nth(2).focus();
      await page.keyboard.press('Control+Enter');
      assert.equal(await page.locator('#detail h2').textContent(),prior,'modified activation is untouched');
      await page.locator('#graph .node').nth(0).focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
      assert.equal(await page.locator('#detail h2').textContent(),cases[0].title);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#graph .node').nth(0).evaluate(el=>el===document.activeElement),true);
      console.log('PASS: keyboard inspection focuses visible details heading, Tab reaches source link, Escape returns to originating case/source, pointer focus and modified keys remain unchanged.');
      for(const width of [320,768,1280])for(const index of [0,1]) {
        await page.setViewportSize({width,height:900});await page.locator('#resetView').click();await page.locator('#zoomIn').click();
        const card=page.locator('#graph .node').nth(index),cards=await diagramMarkup(page),hash=new URL(page.url()).hash,requests=caseRequests;
        for(const action of ['Enter','Space','pointer']) {
          await card.press('Enter');const view=await readView(),heading=await page.locator('#detail h2').textContent(),wasVisible=await card.evaluate(el=>{const r=el.querySelector('rect').getBBox(),v=el.ownerSVGElement.viewBox.baseVal;return r.x>=v.x&&r.y>=v.y&&r.x+r.width<=v.x+v.width&&r.y+r.height<=v.y+v.height});
          const back=page.getByRole('button',{name:'Return to diagram card',exact:true});
          assert.equal(await back.count(),1,'one visible return action per inspection');
          await page.locator('#detail h2').press('Tab');if(index)await page.keyboard.press('Tab');
          assert.equal(await back.evaluate(el=>el===document.activeElement),true,'native Tab reaches the return control after the source link');
          assert.ok(await back.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.width>=44&&r.left>=0&&r.right<=innerWidth}),'return target fits phone/tablet/desktop');
          if(action==='pointer') {
            await page.locator('#graph').hover();for(let i=0;i<6;i++)await page.mouse.wheel(0,-100);
            await page.waitForFunction(w=>Number(document.querySelector('#graph').getAttribute('viewBox').split(' ')[2])<w,view[2]);
            const zoomed=(await readView()).slice(2);await back.click();assert.deepEqual((await readView()).slice(2),zoomed,'pointer return preserves wheel-adjusted zoom');
          } else {await back.press(action);assert.deepEqual((await readView()).slice(2),view.slice(2),'return preserves diagram zoom');if(wasVisible)assert.deepEqual(await readView(),view,'already-visible card return preserves diagram view')}
          assert.equal(await card.evaluate(el=>el===document.activeElement),true);
          assert.ok(await card.evaluate(el=>{const r=el.querySelector('rect').getBoundingClientRect(),g=el.ownerSVGElement.getBoundingClientRect();return r.left>=g.left-1&&r.right<=g.right+1&&r.top>=g.top-1&&r.bottom<=g.bottom+1&&r.top>=-1&&r.bottom<=innerHeight+1}),'return reveals original diagram card');
          assert.equal(await page.locator('#detail h2').textContent(),heading,'return retains preview content');
          assert.equal(await diagramMarkup(page),cards);assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests);
        }
      }
      console.log('PASS: visible Return to diagram card supports native Tab/Enter/Space and pointer at 320/768/1280px, returns to the exact case/source card and preserves zoom/evidence/preview/hash without refetching.');
      const namedRefs=references.map(r=>({...r}));
      references[0].title=references[1].title='Repeated archive title';
      references.push({...references[0],title:'True duplicate excluded'},
        {case_id:1,title:'Repeated archive title',url:'https://user:secret@records.example/private'},
        {case_id:1,url:'https://records.example/untitled?id=4#page=8'});
      await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===5);
      const expectedLabels=['Repeated archive title · Citation 1 of 4','Repeated archive title · Citation 2 of 4','Repeated archive title · Citation 3 of 4','Source document · Citation 4 of 4'];
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        const tree=await cdp.send('Accessibility.getFullAXTree');
        const names=tree.nodes.filter(n=>!n.ignored&&n.role?.value==='button').map(n=>n.name?.value);
        for(const label of expectedLabels)assert.equal(names.filter(n=>n===label).length,1,'native accessibility tree distinguishes repeated/untitled citations');
        assert.equal(await page.locator('#graph .node').count(),5,'true duplicate URL is excluded before numbering');
        const hash=new URL(page.url()).hash,requests=caseRequests;
        await page.locator('#resetView').press('Tab');await page.keyboard.press('Tab');
        for(let i=0;i<4;i++) {
          const card=page.locator('#graph').getByRole('button',{name:expectedLabels[i],exact:true});
          assert.equal(await card.evaluate(el=>el===document.activeElement),true,'native Tab reaches sources in named citation order');
          await page.keyboard.press(i%2?'Space':'Enter');
          assert.equal(await page.locator('#detail h2').textContent(),i===3?'Source document':'Repeated archive title');
          const context='Citation '+(i+1)+' of 4 in Fixture investigation · Case #1.';
          assert.equal(await page.locator('#citationContext').textContent(),context);assert.equal(await page.locator('#detail h2').getAttribute('aria-describedby'),'citationContext');
          assert.equal(await page.locator('#citationContext').count(),1,'one current citation context, no stale duplicates');
          const inspectedTree=await cdp.send('Accessibility.getFullAXTree');
          assert.ok(inspectedTree.nodes.some(n=>!n.ignored&&n.role?.value==='heading'&&n.name?.value===(i===3?'Source document':'Repeated archive title')&&n.description?.value===context),'native heading keeps its source name and adds exact citation/case description');

          if(i===2){assert.equal(await page.locator('#detail a').count(),0);assert.doesNotMatch(await page.locator('#detail').textContent(),/user:secret/)}
          else assert.equal(await page.locator('#detail a').getAttribute('href'),i===0?'https://records.example/a':i===1?'https://records.example/b':'https://records.example/untitled?id=4#page=8');
          await page.keyboard.press('Escape');assert.equal(await card.evaluate(el=>el===document.activeElement),true);
          if(i<3)await page.keyboard.press('Tab');
        }
        await page.locator('#graph .node').first().press('Enter');
        assert.equal(await page.locator('#citationContext').count(),0,'case inspection clears source context');assert.equal(await page.locator('#detail h2').getAttribute('aria-describedby'),'caseContext','case heading has no stale source description');
        assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests);
      }
      references.splice(0,references.length,...namedRefs);await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      console.log('PASS: native AX and Tab/Enter/Space/Escape distinguish same-title and untitled citation cards at 320/768/1280px; numbering follows unique URLs, exact destinations remain separate and unsafe credentials are not exposed.');
      const listIdentityStart=references.length,listTitle='Repeated list title '+('long record '.repeat(16)).trim();
      for(let i=0;i<9;i++)references.push({case_id:1,title:i===2?undefined:listTitle,url:i===7?'https://user:secret@records.example/blocked':'https://records.example/list?id='+i+'#page='+i});
      references.push({case_id:1,title:'True list duplicate excluded',url:'https://records.example/list?id=0#page=0'});
      await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===9);
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        const list=page.locator('#allSources'),summary=list.locator('summary');await summary.press('Enter');
        assert.equal(await list.getByRole('button').count(),11,'numbered list retains every unique indexed citation');
        const labels=await list.getByRole('button').allTextContents();assert.equal(new Set(labels).size,11,'same-title list controls have distinct visible names');
        const tree=await cdp.send('Accessibility.getFullAXTree'),names=tree.nodes.filter(n=>!n.ignored&&n.role?.value==='button').map(n=>n.name?.value);
        for(const label of labels)assert.equal(names.filter(n=>n===label).length,1,'native accessible name exactly matches unique visible button text');
        assert.equal(await page.locator('#graph').getByRole('button',{name:listTitle+' · Citation 3 of 11',exact:true}).count(),1,'list numbers match diagram citation positions');
        assert.equal(await page.locator('#graph').getByRole('button',{name:listTitle+' · Citation 11 of 11',exact:true}).count(),0,'tail fixture is beyond diagram limit');
        const graph=await diagramMarkup(page),view=await page.locator('#graph').getAttribute('viewBox'),hash=new URL(page.url()).hash,requests=caseRequests;
        await summary.press('Tab');for(let i=0;i<4;i++)await page.keyboard.press('Tab');
        for(const [pos,row,key] of [[3,0,'Enter'],[4,1,'Space'],[5,2,'Enter'],[10,7,'Space'],[11,8,'Enter']]) {
          const label='Inspect citation: '+(pos===5?'Source document':listTitle)+' · Citation '+pos+' of 11';
          const button=list.getByRole('button',{name:label,exact:true});
          if(pos===3)assert.equal(await button.evaluate(el=>el===document.activeElement),true,'native Tab reaches first repeated-title control');
          assert.ok(await button.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.right<=innerWidth&&el.scrollWidth<=el.clientWidth}),'long unique label wraps within viewport');
          await button.press(key);assert.equal(await page.locator('#detail h2').textContent(),pos===5?'Source document':listTitle);
          assert.equal(await page.locator('#citationContext').textContent(),'Citation '+pos+' of 11 in Fixture investigation · Case #1.','list inspection retains exact numbered source context beyond diagram limit');
          if(pos===10){assert.equal(await page.locator('#detail a').count(),0);assert.doesNotMatch(await page.locator('#detail').textContent(),/user:secret/)}
          else assert.equal(await page.locator('#detail a').getAttribute('href'),'https://records.example/list?id='+row+'#page='+row);
          await page.getByRole('button',{name:'Return to citation list',exact:true}).press('Enter');
          assert.equal(await button.evaluate(el=>el===document.activeElement),true,'visible Return restores exact numbered control');
        }
        assert.equal(await diagramMarkup(page),graph);assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests);
        const storedBeforeShortcut=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1'));
        for(const modifier of ['Control','Meta'])for(const origin of [summary,list.getByRole('button').last(),list.getByRole('link').last()]) {
          await page.locator('#search').fill('Fixture');await origin.focus();await page.keyboard.press(modifier+'+k');
          const state=await page.locator('#search').evaluate(el=>({focus:el===document.activeElement,start:el.selectionStart,end:el.selectionEnd,length:el.value.length,top:el.getBoundingClientRect().top,bottom:el.getBoundingClientRect().bottom,height:innerHeight}));
          assert.ok(state.focus&&state.start===0&&state.end===state.length&&state.top>=0&&state.bottom<=state.height,'citation-list shortcut reveals and selects existing query');
          assert.equal(await list.getAttribute('open'),'','shortcut preserves expanded citations');
          assert.equal(await diagramMarkup(page),graph);assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests);
          assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),storedBeforeShortcut);
          await page.keyboard.type('No citation shortcut match');assert.equal(await page.locator('#search').inputValue(),'No citation shortcut match');assert.equal(await page.locator('#results button').count(),0);
        }
        await page.locator('#search').fill('');
        assert.doesNotMatch(await list.textContent(),/user:secret/);await summary.press('Space');
      }
      console.log('PASS: Control+K/Meta+K from complete-list summary, tail inspection button and original-source link reveals/selects search at 320/768/1280px; query replacement works with expansion, graph, view, hash, request count and stored drafts preserved.');
      references.splice(listIdentityStart);await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      console.log('PASS: same-title complete-list inspection controls have unique matching visible/native AX citation positions at 320/768/1280px; long labels wrap, duplicates deduplicate, Enter/Space opens exact tail/untitled/blocked records and Return reaches the exact origin without graph/view/hash/refetch changes.');
      const completeStart=references.length,completeCaseStart=cases.length;
      const tailUrl='https://records.example/complete?id=9#page=7';
      for(let i=0;i<7;i++)references.push({case_id:1,title:'Complete citation '+i,publisher:'Fixture archive',url:i===6?tailUrl:'https://records.example/complete?id='+i});
      references.push({case_id:1,title:'Repeated complete record',url:tailUrl},{case_id:1,title:'Blocked credential fixture',url:'https://user:secret@records.example/private'},{case_id:1,title:'Blocked script fixture',url:'javascript:alert(1)'});
      cases.push({id:94,title:'Short citation case'},{id:95,title:'Tail citation related case'});
      references.push({case_id:95,title:'Shared tail fixture',url:tailUrl},{case_id:95,title:'Repeated shared tail fixture',url:tailUrl});
      await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===9);
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        assert.match(await page.locator('#status').textContent(),/^8 of 11 unique public source records shown/);
        assert.equal(await page.locator('#graph .node').nth(8).getAttribute('aria-label'),'Complete citation 5 · Citation 8 of 11');
        const disclosure=page.locator('#allSources'),summary=disclosure.locator('summary');
        assert.equal(await summary.textContent(),'View all 11 indexed citations');assert.equal(await disclosure.getAttribute('open'),null);
        assert.equal(await disclosure.getByRole('link').count(),0,'closed disclosure hides its links from role navigation');
        const graphHtml=await diagramMarkup(page),view=await page.locator('#graph').getAttribute('viewBox'),requests=caseRequests;
        await summary.press('Enter');assert.equal(await disclosure.locator('li').count(),11);assert.equal(await disclosure.getByRole('link').count(),9,'unsafe records have no actionable link');
        assert.doesNotMatch(await disclosure.textContent(),/user:secret|javascript:alert/);
        const tail=disclosure.locator('a').last();assert.equal(await tail.getAttribute('href'),tailUrl);assert.match(await tail.textContent(),/opens in new tab/);assert.equal(await tail.getAttribute('rel'),'noopener noreferrer');assert.equal(await tail.getAttribute('target'),'_blank');
        assert.ok(await disclosure.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'full destination list wraps');
        await summary.press('Tab');assert.equal(await disclosure.getByRole('button').first().evaluate(el=>el===document.activeElement),true);
        const inspectTail=disclosure.getByRole('button',{name:'Inspect citation: Complete citation 6 · Citation 9 of 11',exact:true});
        const currentGraph=page.locator('#graph [aria-current="true"]');
        const currentList=disclosure.locator('button[aria-current="true"]');
        const card=page.locator('#graph .node').nth(1);
        await card.press('Enter');
        assert.equal(await currentGraph.count(),1);
        assert.equal(await card.getAttribute('aria-current'),'true');
        assert.equal(await currentList.count(),1);
        assert.match(await currentList.textContent(),/Citation 1 of 11/);
        await page.keyboard.press('Escape');
        assert.equal(await card.getAttribute('aria-current'),'true','returning focus keeps the displayed citation current');
        assert.equal(await disclosure.getByRole('button').count(),11,'all unique citations have in-page inspection');
        for(const key of ['Enter','Space']) {
          await inspectTail.press(key);
          assert.equal(await page.locator('#detail h2').textContent(),'Complete citation 6');
          assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
          assert.equal(await currentGraph.count(),0,'a citation beyond the diagram cap clears its previous current card');
          assert.equal(await currentList.count(),1);
          assert.equal(await inspectTail.getAttribute('aria-current'),'true');
          assert.equal(await page.locator('#detail a').getAttribute('href'),tailUrl);
          assert.equal(await page.locator('#detail').getByRole('button',{name:'Tail citation related case · Case #95',exact:true}).count(),1,'tail inspection exposes deduplicated exact-URL case context');
          await page.keyboard.press('Escape');
          assert.equal(await inspectTail.evaluate(el=>el===document.activeElement),true,'Escape returns to the exact citation-list control');
          assert.ok(await inspectTail.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.right<=innerWidth&&r.width>=44&&r.height>=44}),'return control is visible and fits viewport');
        }
        for(const action of ['Enter','Space','pointer']) {
          await inspectTail.click();assert.equal(await page.locator('#detail h2').textContent(),'Complete citation 6');
          const back=page.getByRole('button',{name:'Return to citation list',exact:true});assert.equal(await back.count(),1);
          assert.ok(await back.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.right<=innerWidth}),'citation-list return target fits viewport');
          if(action==='pointer'){await summary.click();assert.equal(await disclosure.getAttribute('open'),null);await back.click()}else await back.press(action);
          assert.equal(await inspectTail.evaluate(el=>el===document.activeElement),true,'visible return restores exact tail citation control');assert.notEqual(await disclosure.getAttribute('open'),null);
        }

        await disclosure.getByRole('button',{name:'Inspect citation: Blocked credential fixture · Citation 10 of 11',exact:true}).press('Enter');
        assert.equal(await page.locator('#detail a').count(),0);assert.doesNotMatch(await page.locator('#detail').textContent(),/user:secret|javascript:alert/);
        assert.match(await page.locator('#detail').textContent(),/No safe HTTP/);await page.keyboard.press('Escape');
        await inspectTail.press('Enter');await summary.click();assert.equal(await disclosure.getAttribute('open'),null);
        await page.locator('#detail h2').press('Escape');assert.notEqual(await disclosure.getAttribute('open'),null,'Escape reopens collapsed list to reveal its return control');
        assert.equal(await inspectTail.evaluate(el=>el===document.activeElement),true);
        await inspectTail.press('Enter');await page.locator('#detail').getByRole('button',{name:'Tail citation related case · Case #95',exact:true}).press('Enter');
        assert.equal(await page.locator('#detail h2').textContent(),'Tail citation related case');
        assert.equal(await currentGraph.count(),0);
        assert.equal(await currentList.count(),0);
        await page.keyboard.press('Escape');assert.equal(await page.locator('#graph .node').first().evaluate(el=>el===document.activeElement),true,'related-case navigation resets return target to new investigation');
        await page.goto('https://classic.example/connection-explorer.html#case=1');await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===9);
        await summary.press('Enter');

        assert.equal(await diagramMarkup(page),graphHtml);assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);assert.equal(caseRequests,requests);
        await summary.press('Space');assert.equal(await disclosure.getAttribute('open'),null);await summary.press('Enter');
        await tail.focus();await page.goto('https://classic.example/connection-explorer.html#case=94');await page.waitForFunction(()=>document.querySelector('#detail h2').textContent==='Short citation case');
        assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true,'case hash switch restores focus from a removed citation link');assert.equal(await page.locator('#citationContext').count(),0,'case switch removes old citation context');assert.equal(await page.locator('#detail h2').getAttribute('aria-describedby'),'caseContext');assert.equal(await disclosure.isVisible(),false);assert.equal(await disclosure.locator('li').count(),0,'case change removes old citation destinations');
        await page.goto('https://classic.example/connection-explorer.html#case=1');await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===9);assert.equal(await disclosure.getAttribute('open'),null);
      }
      console.log('PASS: complete-list citations beyond the diagram limit support native Enter/Space/pointer inspection, exact URL and shared-case context, safe blocked-URL feedback, visible Escape return including collapsed lists, and related-case focus reset at 320/768/1280px.');
      references.splice(completeStart);cases.splice(completeCaseStart);await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      assert.equal(await page.locator('#allSources').isVisible(),false);
      console.log('PASS: cases over eight citations retain eight diagram cards plus a native complete-list disclosure at 320/768/1280px; 11 distinct records/9 safe full links, exact tail query/fragment, true-repeat dedup, keyboard Enter/Space/Tab, no unsafe URL echo, wrapping and hash-switch focus cleanup pass without graph/view/refetch changes.');
      const unavailableRefsStart=references.length,unavailableCasesStart=cases.length,sharedUrl=references[0].url;
      references.push({case_id:9090,title:'Unindexed case citation fixture',url:sharedUrl});
      await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});const card=page.locator('#graph .node').nth(1),graphHtml=await diagramMarkup(page),hash=new URL(page.url()).hash;
        await card.press('Enter');assert.equal(await page.locator('#detail h3').count(),0,'unindexed reference does not imply a navigable related-case section');
        assert.equal(await page.locator('#detail ul').count(),0,'no empty related-case list');
        assert.match(await page.locator('#detail').textContent(),/No other published case in this index cites this exact URL/);
        assert.equal(await page.locator('#detail a').getAttribute('href'),sharedUrl);assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Tab');assert.equal(await page.locator('#detail a').evaluate(el=>el===document.activeElement),true);await page.keyboard.press('Escape');assert.equal(await card.evaluate(el=>el===document.activeElement),true);
        assert.equal(await diagramMarkup(page),graphHtml);assert.equal(new URL(page.url()).hash,hash);
      }
      cases.push({id:93,title:'Loaded matching fixture'});
      references.push({case_id:93,title:'Loaded shared citation',url:sharedUrl},{case_id:93,title:'Repeated loaded citation',url:sharedUrl});
      await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});await page.locator('#graph .node').nth(1).press('Enter');
        assert.equal(await page.locator('#detail h3').textContent(),'Other cases citing this exact URL');assert.equal(await page.locator('#detail li button').count(),1,'only loaded case appears once despite repeated/unknown references');
        await page.locator('#detail').getByRole('button',{name:'Loaded matching fixture · Case #93',exact:true}).press('Space');await page.waitForFunction(()=>location.hash==='#case=93');
        assert.equal(await page.locator('#detail h2').textContent(),'Loaded matching fixture');await page.keyboard.press('Escape');assert.equal(await page.locator('#graph .node').first().evaluate(el=>el===document.activeElement),true);
        await page.goto('https://classic.example/connection-explorer.html#case=1');await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      }
      references.splice(unavailableRefsStart);cases.splice(unavailableCasesStart);await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      console.log('PASS: references to unindexed cases yield the scoped no-related-case message without empty heading/list; mixed loaded/unknown references show one deduplicated navigable case with exact URL, heading focus, Tab/Space/Escape and unchanged source cards at 320/768/1280px.');
      const exactRefsStart=references.length,exactCasesStart=cases.length;
      const exactFixtures=[
        [90,'Record one','https://records.example/document?id=1#page=2'],
        [91,'Record two','https://records.example/document?id=2#page=2'],
        [92,'Record fragment','https://records.example/document?id=1#page=3']
      ];
      for(const [id,title,url] of exactFixtures){cases.push({id,title:'Exact URL case '+id});references.push({case_id:1,title,url},{case_id:id,title:'Shared '+title,url})}
      references.push({case_id:1,title:'Repeated record one',url:exactFixtures[0][2]});
      await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===6);
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        assert.equal(await page.getByRole('button',{name:'Repeated record one'}).count(),0,'identical serialized URL still deduplicates within a case');
        for(const [id,title,url] of exactFixtures) {
          const card=page.locator('#graph').getByRole('button',{name:title});await card.press('Enter');
          assert.equal(await page.locator('#detail .indexed-url').textContent(),'Indexed URL: '+url);
          assert.equal(await page.locator('#detail a').getAttribute('href'),url);
          assert.equal(await page.locator('#detail h3').textContent(),'Other cases citing this exact URL');
          assert.equal(await page.locator('#detail li button').count(),1,'same path with a different query or fragment is not a shared citation');
          const related=page.locator('#detail').getByRole('button',{name:'Exact URL case '+id+' · Case #'+id,exact:true});
          await related.press('Enter');await page.waitForFunction(id=>location.hash==='#case='+id,id);
          assert.equal(await page.locator('#detail h2').textContent(),'Exact URL case '+id);
          assert.equal((await page.locator('#graph .node').nth(1).getAttribute('aria-label')).replace(/ · Citation \d+ of \d+$/,''),'Shared '+title);
          await page.keyboard.press('Escape');assert.equal(await page.locator('#graph .node').first().evaluate(el=>el===document.activeElement),true);
          await page.goto('https://classic.example/connection-explorer.html#case=1');await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===6);
        }
      }
      references.splice(exactRefsStart);cases.splice(exactCasesStart);
      await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      console.log('PASS: distinct query/fragment source URLs retain separate cards and exact preview links; related-case navigation excludes same-path different destinations at 320/768/1280px, while true duplicates still deduplicate and Enter/Escape retain exact case identity.');
      const citationTargetStart=references.length,citationTargetLong='https://records.example/list-target?record='+ 'x'.repeat(300)+'&id=42#page=7';
      for(let i=0;i<7;i++)references.push({case_id:1,title:'List target '+i,url:i===6?citationTargetLong:'https://records.example/list-target?id='+i});
      const citationTargetRoute=async route=>route.fulfill({contentType:'text/html',body:'<h1>Citation destination fixture</h1>'});
      await page.context().route('https://records.example/**',citationTargetRoute);
      await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===9);
      for(const width of [320,768,1280])for(const forced of [false,true]) {
        await page.setViewportSize({width,height:900});await page.emulateMedia({forcedColors:forced?'active':'none'});
        const list=page.locator('#allSources'),summary=list.locator('summary');await summary.press('Enter');
        const links=list.getByRole('link');assert.equal(await links.count(),9);
        const targets=await links.evaluateAll(es=>es.map(el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height,left:r.left,right:r.right,overflow:el.scrollWidth>el.clientWidth}}));
        assert.ok(targets.every(r=>r.width>=44&&r.height>=44&&r.left>=0&&r.right<=width&&!r.overflow),'all citation-list links have wrapping 44px targets within viewport');
        const graph=await diagramMarkup(page),view=await page.locator('#graph').getAttribute('viewBox'),hash=new URL(page.url()).hash,requests=caseRequests,stored=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1'));
        for(const [index,url] of [[0,'https://records.example/a'],[8,citationTargetLong]]) {
          const row=list.locator('li').nth(index),link=row.getByRole('link');await row.getByRole('button').press('Tab');
          assert.equal(await link.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')&&getComputedStyle(el).outlineWidth==='3px'),true,'native Tab reaches source link with visible focus');
          assert.equal(await link.getAttribute('href'),url);assert.equal(await link.getAttribute('target'),'_blank');assert.equal(await link.getAttribute('rel'),'noopener noreferrer');assert.match(await link.textContent(),/opens in new tab/);
          const popupReady=page.context().waitForEvent('page');
          if(forced)await link.press('Enter');else{const box=await link.boundingBox();await link.click({position:{x:box.width/2,y:box.height-3}})}
          const popup=await popupReady;await popup.waitForLoadState('domcontentloaded');assert.equal(popup.url(),url);assert.equal(await popup.locator('h1').textContent(),'Citation destination fixture');await popup.close();
        }
        assert.equal(await diagramMarkup(page),graph);assert.equal(await page.locator('#graph').getAttribute('viewBox'),view);assert.equal(new URL(page.url()).hash,hash);assert.equal(caseRequests,requests);assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),stored);
        assert.equal(await list.evaluate(el=>el.scrollWidth<=el.clientWidth),true);await summary.press('Space');
      }
      await page.emulateMedia({forcedColors:'none'});await page.context().unroute('https://records.example/**',citationTargetRoute);references.splice(citationTargetStart);await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===3);
      console.log('PASS: complete citation-list source links have wrapping 44px targets at 320/768/1280px including forced colors; native Tab focus, Enter and lower-padding clicks open exact short and long query/fragment tail URLs in intercepted new tabs without diagram/hash/request/storage changes.');
      const destination='https://records.example/long?record='+ 'x'.repeat(300)+'&id=42#page=7';
      const unsafe=[{title:'Script citation',url:'javascript:alert(1)'},
        {title:'Credential citation',url:'https://user:password@records.example/private'},
        {title:'File citation',url:'file:///fixture'}];
      references.push({case_id:1,title:'Exact destination citation',url:destination},...unsafe.map(r=>({case_id:1,...r})));
      await page.reload();
      await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===7);
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        await page.locator('#graph .node').nth(3).focus();await page.keyboard.press('Enter');
        assert.equal(await page.locator('#detail .indexed-url').textContent(),'Indexed URL: '+destination);
        assert.equal(await page.locator('#detail a').getAttribute('href'),destination);assert.equal(await page.title(),'Case #1: Fixture investigation | Evidence Atlas','source preview keeps the owning investigation in the tab title');
        assert.match(await page.locator('#detail a').textContent(),/records.example.*opens in new tab/);
        assert.equal(await page.locator('#detail a').getAttribute('target'),'_blank');
        assert.equal(await page.locator('#detail a').getAttribute('rel'),'noopener noreferrer');
        assert.ok(await page.locator('#detail .indexed-url').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth));
        await page.keyboard.press('Tab');
        assert.equal(await page.locator('#detail a').evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Escape');
      }
      const sourceTargetRequests=[],sourceTargetRoute=async route=>{if(route.request().isNavigationRequest()){sourceTargetRequests.push(route.request().url());return route.fulfill({contentType:'text/html',body:'<h1>Indexed destination fixture</h1>'})}return route.fulfill({status:204})};
      await page.context().route('https://records.example/**',sourceTargetRoute);
      for(const width of [320,768,1280])for(const [index,url] of [[1,'https://records.example/a'],[3,destination]]) {
        await page.setViewportSize({width,height:900});const card=page.locator('#graph .node').nth(index);await card.press('Enter');await page.keyboard.press('Tab');const link=page.locator('#detail>a');
        assert.equal(await link.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')&&parseFloat(getComputedStyle(el).outlineWidth)>=3),true);
        const target=await link.evaluate(el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height,left:r.left,right:r.right,viewport:innerWidth,overflow:el.scrollWidth>el.clientWidth}});
        assert.ok(target.width>=44&&target.height>=44&&target.left>=0&&target.right<=target.viewport&&!target.overflow,'source action has a wrapping 44px target inside the viewport');
        const hash=new URL(page.url()).hash,view=await readView(),requests=caseRequests,popupReady=page.context().waitForEvent('page');
        await link.click({position:{x:target.width/2,y:target.height-3}});const popup=await popupReady;await popup.waitForLoadState('domcontentloaded');assert.equal(popup.url(),url);assert.equal(await popup.locator('h1').textContent(),'Indexed destination fixture');await popup.close();
        assert.equal(new URL(page.url()).hash,hash);assert.deepEqual(await readView(),view);assert.equal(caseRequests,requests);assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
        await link.focus();await page.keyboard.press('Escape');assert.equal(await card.evaluate(el=>el===document.activeElement),true);
      }
      await page.context().unroute('https://records.example/**',sourceTargetRoute);assert.equal(sourceTargetRequests.length,6);
      console.log('PASS: source preview actions have non-overflowing 44px targets and visible native Tab focus at 320/768/1280px; lower-padding pointer clicks open exact short/query/fragment destinations in intercepted new tabs without changing case/view/public requests; Escape returns to the card.');
      for(let i=4;i<7;i++) {
        await page.locator('#graph .node').nth(i).focus();await page.keyboard.press('Enter');
        assert.equal(await page.locator('#detail a').count(),0);
        assert.equal(await page.locator('#detail .indexed-url').count(),0);
        assert.match(await page.locator('#detail').textContent(),/No safe HTTP\(S\) destination/);
        assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#graph .node').nth(i).evaluate(el=>el===document.activeElement),true);
      }
      await page.locator('#graph .node').first().press('Enter');
      assert.equal(await page.locator('#detail .indexed-url').count(),0,'case card has no invented citation URL');
      console.log('PASS: full indexed destination preserves long query/fragment, wraps at 320/768/1280px and labels host/new tab; script/file/credential citations render no link and retain keyboard return.');
      cases.push({id:2,title:'Related fixture investigation',summary:'Second fixture summary'});
      references.push({case_id:2,title:'Shared fixture citation',url:references[0].url});
      ignoreHashNavigation=true;
      await page.goto('https://classic.example/connection-explorer.html#case=1');await page.reload();
      await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===7);
      await page.goto('https://classic.example/connection-explorer.html#case=2');
      assert.equal(new URL(page.url()).hash,'#case=2');
      assert.equal(await page.locator('#detail h2').textContent(),'Fixture investigation','baseline changes URL but retains the previous investigation');
      console.log('PASS: baseline fragment navigation reproduces a case URL/diagram mismatch without a hash listener.');
      ignoreHashNavigation=false;
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        await page.goto('https://classic.example/connection-explorer.html#case=1');await page.reload();
        await page.waitForFunction(()=>document.querySelector('#graph .node')?.getAttribute('aria-label')==='Fixture investigation');
        await page.locator('#newCase').click();await page.locator('#draftTitle').fill('Keep navigation draft');
        const saved=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),requests=caseRequests;
        await page.locator('#graph .node').nth(1).press('Enter');
        await page.goto('https://classic.example/connection-explorer.html#case=2');
        await page.waitForFunction(()=>document.querySelector('#detail h2').textContent==='Related fixture investigation');
        assert.equal(await page.locator('#graph .node').first().getAttribute('aria-label'),'Related fixture investigation');
        assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true,'replaced explorer focus reaches the new heading');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#graph .node').first().evaluate(el=>el===document.activeElement),true);
        await page.goBack();
        await page.waitForFunction(()=>document.querySelector('#detail h2').textContent==='Fixture investigation');
        await page.goForward();
        await page.waitForFunction(()=>document.querySelector('#detail h2').textContent==='Related fixture investigation');
        assert.equal(await page.locator('#search-status').textContent(),'Opened investigation: Related fixture investigation · Case #2. Search again to find another case.');assert.equal(await page.title(),'Case #2: Related fixture investigation | Evidence Atlas','history navigation updates the tab identity');
        await page.locator('#draftTitle').click();
        await page.goto('https://classic.example/connection-explorer.html#case=1');
        await page.waitForFunction(()=>document.querySelector('#detail h2').textContent==='Fixture investigation');
        assert.equal(await page.locator('#draftTitle').evaluate(el=>el===document.activeElement),true,'navigation does not steal focus from draft editing');
        const view=await page.locator('#graph').getAttribute('viewBox');
        await page.goto('https://classic.example/connection-explorer.html#case=999999');
        await page.waitForFunction(()=>document.querySelector('#search-status').textContent.includes('No published investigation matches'));
        assert.equal(await page.locator('#detail h2').textContent(),'Fixture investigation');
        assert.equal(await page.locator('#graph').getAttribute('viewBox'),view,'unknown case preserves the current graph');assert.equal(await page.title(),'Case #1: Fixture investigation | Evidence Atlas','unknown in-session link retains the displayed case title');
        await page.goBack();
        await page.waitForFunction(()=>document.querySelector('#search-status').textContent.startsWith('Opened investigation: Fixture investigation · Case #1.'));
        assert.equal(await page.locator('#graph').getAttribute('viewBox'),view,'returning to the already open case preserves its view');
        assert.equal(await page.locator('#draftTitle').evaluate(el=>el===document.activeElement),true);
        assert.equal(await page.locator('#draftTitle').inputValue(),'Keep navigation draft');
        assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),saved);
        assert.equal(caseRequests,requests,'same-document navigation does not reload public data');
        await page.locator('#cancelDraft').click();
      }
      console.log('PASS: hash links and browser Back/Forward restore the matching investigation at 320/768/1280px without data refetch or changing private drafts; explorer focus/Escape recover, draft focus is retained, and unknown case links are explained without fabricated records.');
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});await page.goto('https://classic.example/connection-explorer.html#case=999999');await page.reload();await page.waitForFunction(()=>document.querySelector('#detail h2').textContent==='Investigation unavailable');
        assert.equal(new URL(page.url()).hash,'#case=999999','initial unavailable link is never rewritten to the first case');assert.equal(await page.title(),'Investigation unavailable | Evidence Atlas');assert.equal(await page.locator('#caseContext').count(),0);await expectInspectorName('Investigation unavailable');assert.equal(await page.locator('#graph .node').count(),0);assert.equal(await page.locator('#detail a').count(),0);assert.equal(await page.locator('#allSources').isVisible(),false);assert.equal(await page.locator('#allSourcesList li').count(),0);
        assert.equal(await page.locator('#search').isEnabled(),true);assert.equal(await page.locator('#retryLoad').isVisible(),false);assert.match(await page.locator('#search-status').textContent(),/loaded index.*Search published cases/);assert.equal(await page.locator('#search-status').getAttribute('role'),'status');assert.equal(await page.locator('#status').textContent(),'The requested investigation is not in the loaded public index.');assert.equal(await page.locator('#status').getAttribute('role'),'status');
        assert.ok(await page.locator('#detail').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth));
        await page.locator('#newCase').click();await page.locator('#draftTitle').fill('Keep direct-link recovery notes');await page.locator('#draftNotes').fill('Unfinished recovery evidence');const saved=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),requests=caseRequests;
        await page.goto('https://classic.example/connection-explorer.html#case=888888');await page.waitForFunction(()=>location.hash==='#case=888888');assert.doesNotMatch(await page.locator('#search-status').textContent(),/current investigation remains open/);assert.equal(await page.locator('#graph .node').count(),0);assert.equal(await page.locator('#draftNotes').evaluate(el=>el===document.activeElement),true,'unavailable hash navigation retains the editor most recently used');
        await page.locator('#search').fill('Case #2');await page.locator('#search').press('Tab');assert.equal(await page.getByRole('button',{name:'Related fixture investigation · Case #2',exact:true}).evaluate(el=>el===document.activeElement),true);await page.keyboard.press('Enter');
        assert.equal(new URL(page.url()).hash,'#case=2');assert.equal(await page.locator('#detail h2').textContent(),'Related fixture investigation');assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);assert.equal(await page.locator('#graph .node').first().getAttribute('aria-label'),'Related fixture investigation');await page.keyboard.press('Escape');assert.equal(await page.locator('#graph .node').first().evaluate(el=>el===document.activeElement),true);
        assert.equal(await page.locator('#draftTitle').inputValue(),'Keep direct-link recovery notes');assert.equal(await page.locator('#draftNotes').inputValue(),'Unfinished recovery evidence');assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),saved);assert.equal(caseRequests,requests);await page.locator('#cancelDraft').click();
      }
      console.log('PASS: fresh unavailable direct links retain the requested hash and show scoped loaded-index guidance without a substituted case/graph/source list at 320/768/1280px; search remains enabled and native Tab/Enter/Escape recovers the chosen case without refetching or losing unfinished draft text/storage.');

      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        await page.goto('https://classic.example/connection-explorer.html#case=1');
        await page.reload();
        await page.waitForFunction(()=>document.querySelector('#graph .node')?.getAttribute('aria-label')==='Fixture investigation');
        const oldSource=await page.locator('#graph .node').nth(1).elementHandle();
        await page.locator('#graph .node').nth(1).press('Enter');
        await page.keyboard.press('Tab');await page.keyboard.press('Tab');
        const related=page.getByRole('button',{name:'Related fixture investigation · Case #2',exact:true});
        assert.equal(await related.evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Enter');
        assert.equal(new URL(page.url()).hash,'#case=2');
        assert.equal(await oldSource.evaluate(el=>el.isConnected),false,'old graph card was replaced');
        assert.equal(await page.locator('#detail h2').textContent(),'Related fixture investigation');
        assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
        assert.equal(await page.locator('#detail h2').evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#graph .node').first().evaluate(el=>el===document.activeElement),true);
        assert.equal(await page.locator('#graph .node').first().getAttribute('aria-label'),'Related fixture investigation');
        await page.keyboard.press('Enter');await page.keyboard.press('Tab');
        assert.equal(await page.getByRole('button',{name:'Return to diagram card',exact:true}).evaluate(el=>el===document.activeElement),true,'Tab reaches visible return action in current-case details');
        await page.keyboard.press('Tab');
        assert.equal(await page.locator('#newCase').evaluate(el=>el===document.activeElement),true,'Tab can leave current-case details');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#newCase').evaluate(el=>el===document.activeElement),true,'Escape outside inspector is untouched');
      }
      console.log('PASS: shared-citation case navigation focuses the new investigation heading, Escape reaches its live case card, and Tab leaves details at 320/768/1280px without returning to removed cards.');
      const originalRelatedTitle=cases[1].title;cases[1].title='Other';
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        for(const action of ['Enter','Space','pointer']) {
          await page.goto('https://classic.example/connection-explorer.html#case=1');await page.reload();
          await page.waitForFunction(()=>document.querySelector('#graph .node')?.getAttribute('aria-label')==='Fixture investigation');
          await page.locator('#graph .node').nth(1).press('Enter');
          const related=page.getByRole('button',{name:'Other · Case #2',exact:true}),requests=caseRequests;
          assert.ok(await related.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth&&el.scrollWidth<=el.clientWidth}),'short related-case target is at least 44px and fits');
          await page.keyboard.press('Tab');await page.keyboard.press('Tab');
          assert.equal(await related.evaluate(el=>el===document.activeElement),true);
          assert.equal(await related.evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
          if(action==='pointer')await related.click({position:{x:12,y:42}});else await page.keyboard.press(action);
          await page.waitForFunction(()=>location.hash==='#case=2'&&document.querySelector('#detail h2')?.textContent==='Other');
          assert.equal(new URL(page.url()).hash,'#case=2');assert.equal(await page.locator('#detail h2').textContent(),'Other');
          assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
          await page.keyboard.press('Escape');assert.equal(await page.locator('#graph .node').first().evaluate(el=>el===document.activeElement),true);
          assert.equal(caseRequests,requests,'related-case navigation never refetches public data');
        }
      }
      cases[1].title=originalRelatedTitle;
      console.log('PASS: source inspector related-case buttons have 44px targets within 320/768/1280px; native Tab focus, Enter/Space and lower-edge pointer activation open the exact case with heading focus and Escape recovery without refetching.');
      pauseCases=true;
      const paused=new Promise(resolve=>casesPaused=resolve);
      await page.reload();await paused;
      assert.equal(await page.title(),'Loading investigations | Evidence Atlas');
      assert.equal(await page.locator('#search').isDisabled(),true,'loading search cannot report a false no-match');
      assert.equal(await page.locator('#search-status').textContent(),'Loading published case search…');
      assert.equal(await page.locator('#results button').count(),0);
      pauseCases=false;releaseCases();
      await page.waitForFunction(()=>!document.querySelector('#search').disabled);
      assert.equal(await page.locator('#search-status').textContent(),'Type a title or case ID to search 2 published cases.');
      cases.push(...Array.from({length:20},(_,i)=>({id:i+3,title:'SearchMatch '+(i+1)})));
      await page.reload();await page.waitForFunction(()=>!document.querySelector('#search').disabled);
      assert.equal(await page.locator('#search').getAttribute('aria-describedby'),'searchHelp search-status');
      assert.equal(await page.locator('#search-status').getAttribute('role'),'status');
      assert.equal(await page.locator('#search-status').getAttribute('aria-atomic'),'true');
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        const caseTitle=await page.locator('#detail h2').textContent(),caseHash=new URL(page.url()).hash;
        await page.locator('#search').fill('SearchMatch');
        assert.equal(await page.locator('#results button').count(),15);
        const targetRects=await page.locator('#results button').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}}));
        for(const r of targetRects)assert.ok(r.width>=44&&r.height>=44,'search result target is at least 44px');
        for(let i=0;i<targetRects.length;i++)for(let j=i+1;j<targetRects.length;j++){
          const a=targetRects[i],b=targetRects[j];assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,'search result targets do not overlap');
        }
        for(let i=0;i<15;i++){
          await page.keyboard.press('Tab');
          const result=page.locator('#results button').nth(i);
          assert.equal(await result.evaluate(el=>el===document.activeElement),true,'Tab reaches every result in order');
          assert.ok(await result.evaluate(el=>{const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();return r.top>=p.top-1&&r.bottom<=p.bottom+1&&r.left>=0&&r.right<=innerWidth}),'keyboard reveals complete target within scrollable results');
        }
        const resultSnapshot=await page.locator('#results').innerHTML(),viewBeforeReturn=await page.locator('#graph').getAttribute('viewBox'),requestsBeforeReturn=caseRequests;
        const lastResult=page.locator('#results button').last();
        for(const modifier of [{altKey:true},{ctrlKey:true},{metaKey:true},{shiftKey:true},{isComposing:true}]){
          assert.equal(await lastResult.evaluate((el,modifier)=>{const e=new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true,...modifier});el.dispatchEvent(e);return e.defaultPrevented},modifier),false,'modified/composing Escape is not intercepted');
          assert.equal(await lastResult.evaluate(el=>el===document.activeElement),true);
        }
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#search').evaluate(el=>el===document.activeElement),true,'Escape returns directly from last result to search');
        assert.deepEqual(await page.locator('#search').evaluate(el=>[el.selectionStart,el.selectionEnd]),[0,11],'query selected for replacement');
        assert.equal(await page.locator('#search').inputValue(),'SearchMatch');
        assert.equal(await page.locator('#results').innerHTML(),resultSnapshot,'return preserves exact result buttons');
        assert.equal(await page.locator('#graph').getAttribute('viewBox'),viewBeforeReturn);assert.equal(caseRequests,requestsBeforeReturn);
        assert.equal(await page.locator('#search-status').textContent(),'15 of 20 matching published cases shown. Refine your search to find other cases.');
        assert.equal(await page.locator('#search').evaluate(el=>el===document.activeElement),true);
        assert.ok(await page.locator('#search-status').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth));
        await page.keyboard.type('SearchMatch 20');assert.equal(await page.locator('#search').inputValue(),'SearchMatch 20');assert.equal(await page.locator('#results button').count(),1,'native replacement typing refines results');
        await page.locator('#search').fill('NoMatchingFixture');
        assert.equal(await page.locator('#results button').count(),0);
        assert.equal(await page.locator('#search-status').textContent(),'No matching published cases. Try another title or case ID.');
        await page.locator('#search').fill('');
        assert.equal(await page.locator('#results button').count(),0);
        assert.equal(await page.locator('#search-status').textContent(),'Type a title or case ID to search 22 published cases.');
        assert.equal(await page.locator('#search').evaluate(el=>el===document.activeElement),true);
        assert.equal(await page.locator('#detail h2').textContent(),caseTitle);
        assert.equal(new URL(page.url()).hash,caseHash,'query updates do not navigate');
      }
      console.log('PASS: native Escape from the last of 15 search results returns/selects the query for replacement at 320/768/1280px, preserving result buttons/view/case and request count; modified/composing Escape stays untouched and replacement typing refines results.');
      await page.locator('#search').fill('SearchMatch 20');
      assert.equal(await page.locator('#search-status').textContent(),'1 matching published case.');
      await page.locator('#results button').press('Enter');
      assert.equal(new URL(page.url()).hash,'#case=22');
      assert.equal(await page.locator('#search-status').textContent(),'Opened investigation: SearchMatch 20 · Case #22. Search again to find another case.');assert.equal(await page.title(),'Case #22: SearchMatch 20 | Evidence Atlas','search selection updates browser tab title');
      assert.equal(await page.locator('#results button').count(),0);
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        for(const key of ['Enter','Space']) {
          await page.locator('#search').fill('SearchMatch 20');
          await page.locator('#search').press('Tab');
          const result=page.locator('#results button');
          assert.equal(await result.evaluate(el=>el===document.activeElement),true);
          const removed=await result.elementHandle();
          await page.keyboard.press(key);
          assert.equal(await removed.evaluate(el=>el.isConnected),false);
          assert.equal(new URL(page.url()).hash,'#case=22');
          assert.equal(await page.locator('#detail h2').textContent(),'SearchMatch 20');
          assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
          assert.equal(await page.locator('#detail h2').evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
          assert.ok(await page.locator('#detail h2').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}),'focused details scroll into view');
          await page.keyboard.press('Escape');
          assert.equal(await page.locator('#graph .node').first().evaluate(el=>el===document.activeElement),true);
          await page.keyboard.press('Enter');await page.keyboard.press('Tab');
          assert.equal(await page.getByRole('button',{name:'Return to diagram card',exact:true}).evaluate(el=>el===document.activeElement),true,'selected-case details include the visible return control');
          await page.keyboard.press('Tab');
          assert.equal(await page.locator('#newCase').evaluate(el=>el===document.activeElement),true,'Tab leaves selected-case details');
        }
        await page.locator('#search').fill('Fixture investigation');
        await page.locator('#results button').first().click({position:{x:12,y:42}});
        assert.equal(await page.locator('#detail h2').textContent(),'Fixture investigation');
        assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true,'pointer selection also avoids removed-control focus');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#graph .node').first().evaluate(el=>el===document.activeElement),true);
      }
      console.log('PASS: search results have non-overlapping 44px targets, native Tab reveals all 15 scrollable results and lower-edge pointer clicks open the exact case at 320/768/1280px.');
      console.log('PASS: search-result Enter/Space and pointer selection focus the opened investigation heading; removed result is detached, heading is visible with keyboard outline, Escape reaches the live case card and Tab can leave details at 320/768/1280px.');
      const duplicateTitle='Duplicate investigation '+ 'x'.repeat(120);
      cases.push({id:23,title:duplicateTitle,summary:'First distinct record'}, {id:24,title:duplicateTitle,summary:'Second distinct record'});
      references.push({case_id:23,title:'First distinct source',url:'https://records.example/first'}, {case_id:24,title:'Second distinct source',url:'https://records.example/second'});
      await page.reload();await page.waitForFunction(()=>!document.querySelector('#search').disabled);
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        for(const [i,id,summary,source] of [[0,23,'First distinct record','First distinct source'],[1,24,'Second distinct record','Second distinct source']]) {
          await page.locator('#search').fill('Duplicate investigation');
          assert.equal(await page.locator('#results button').count(),2,'same-title records remain separate');
          const label=duplicateTitle+' · Case #'+id;
          const result=page.locator('#results').getByRole('button',{name:label,exact:true});
          assert.equal(await result.textContent(),label,'visible text and accessible name agree');
          assert.ok(await result.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'long title plus ID wraps');
          await page.locator('#search').press('Tab');
          if(i)await page.keyboard.press('Tab');
          assert.equal(await result.evaluate(el=>el===document.activeElement),true);
          await page.keyboard.press(i?'Space':'Enter');
          await page.waitForFunction(id=>location.hash==='#case='+id,id);
          assert.equal(new URL(page.url()).hash,'#case='+id);
          assert.equal(await page.locator('#detail h2').textContent(),duplicateTitle);
          assert.equal(await page.locator('#caseContext').textContent(),'Investigation · Case #'+id);
          assert.equal(await page.locator('#detail h2').getAttribute('aria-describedby'),'caseContext');
          assert.ok(await page.locator('#caseContext').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'case identity wraps within inspector');
          const {nodes:caseAX}=await cdp.send('Accessibility.getFullAXTree');
          assert.ok(caseAX.some(n=>!n.ignored&&n.role?.value==='heading'&&n.name?.value===duplicateTitle&&n.description?.value==='Investigation · Case #'+id),'native focused heading describes exact same-title case ID');
          assert.equal(await page.locator('#detail p:not(.case-context)').textContent(),summary);
          assert.equal((await page.locator('#graph .node').nth(1).getAttribute('aria-label')).replace(/ · Citation \d+ of \d+$/,''),source);
          assert.equal(await page.locator('#search-status').textContent(),'Opened investigation: '+label+'. Search again to find another case.');
          assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
        }
      }
      await page.getByRole('link',{name:'New Evidence Board',exact:true}).press('Enter');
      await page.waitForURL('https://classic.example/evidence-board.html#case=24');
      await page.waitForFunction(()=>document.querySelector('#cards')?.textContent.includes('Second distinct source'));
      assert.equal(await page.locator('#heading').innerText(),duplicateTitle);
      await page.goBack();
      await page.waitForFunction(()=>document.getElementById('caseContext')?.textContent==='Investigation · Case #24');
      console.log('PASS: keyboard navigation opens the selected same-title case on the evidence board and Back restores the explorer.');
      console.log('PASS: visible case context and native heading description distinguish same-title investigation IDs at 320/768/1280px; search/related selection keeps exact summary/source and source/error inspection clears stale context.');
      console.log('PASS: same-title search results have distinct visible/accessibility case IDs, wrap long labels, and native Tab/Enter/Space open the exact record, summary, source and confirmation at 320/768/1280px without merging records.');
      // Equal titles in the source inspector must remain distinguishable, just like search results.
      const identityRefsStart=references.length;
      references.push({case_id:23,title:'Shared identity fixture',url:'https://records.example/identity'},
        {case_id:24,title:'Shared identity fixture',url:'https://records.example/identity'},
        {case_id:1,title:'Shared identity fixture',url:'https://records.example/identity'},
        {case_id:23,title:'Repeated shared reference',url:'https://records.example/identity'});
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        for(const [id,summary,key] of [[23,'First distinct record','Enter'],[24,'Second distinct record','Space']]) {
          await page.goto('https://classic.example/connection-explorer.html#case=1');await page.reload();
          await page.waitForFunction(()=>document.querySelector('#graph .node')?.getAttribute('aria-label')==='Fixture investigation');
          await page.getByRole('button',{name:'Shared identity fixture'}).press('Enter');
          assert.equal(await page.locator('#detail li button').count(),2,'repeated citations do not duplicate related cases');
          for(const relatedId of [23,24]) {
            const label=duplicateTitle+' · Case #'+relatedId;
            const button=page.locator('#detail').getByRole('button',{name:label,exact:true});
            assert.equal(await button.textContent(),label,'visible label includes the same ID as the accessible name');
            assert.ok(await button.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'long related-case label wraps');
          }
          const target=page.locator('#detail').getByRole('button',{name:duplicateTitle+' · Case #'+id,exact:true});
          await page.keyboard.press('Tab');await page.keyboard.press('Tab');
          if(id===24)await page.keyboard.press('Tab');
          assert.equal(await target.evaluate(el=>el===document.activeElement),true);
          await page.keyboard.press(key);
          await page.waitForFunction(id=>location.hash==='#case='+id,id);
          assert.equal(new URL(page.url()).hash,'#case='+id);
          assert.equal(await page.locator('#detail p:not(.case-context)').textContent(),summary);
          assert.equal(await page.locator('#detail h2').textContent(),duplicateTitle);
          assert.equal(await page.locator('#caseContext').textContent(),'Investigation · Case #'+id);
          assert.equal(await page.locator('#detail h2').getAttribute('aria-describedby'),'caseContext');
          assert.ok(await page.locator('#caseContext').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'case identity wraps within inspector');
          const {nodes:caseAX}=await cdp.send('Accessibility.getFullAXTree');
          assert.ok(caseAX.some(n=>!n.ignored&&n.role?.value==='heading'&&n.name?.value===duplicateTitle&&n.description?.value==='Investigation · Case #'+id),'native focused heading describes exact same-title case ID');
          assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
          await page.keyboard.press('Escape');
          assert.equal(await page.locator('#graph .node').first().evaluate(el=>el===document.activeElement),true);
        }
      }
      console.log('PASS: same-title related-case buttons expose distinct visible/accessibility IDs, deduplicate repeated citations, wrap at 320/768/1280px and native Tab/Enter/Space open the exact record with heading focus and Escape return.');
      references.splice(identityRefsStart);
      const longCaseTitle='Long investigation '+ 'X'.repeat(120),longSummary='Document identifier: '+ 'ABC123'.repeat(35);
      const longSourceTitle='Long source '+ 'Y'.repeat(120),longPublisher='Archive'+ 'Z'.repeat(100);
      cases.push({id:25,title:longCaseTitle,summary:longSummary});
      references.push({case_id:25,title:longSourceTitle,publisher:longPublisher,url:'https://records.example/long-record'});
      const pageWidth=()=>page.evaluate(()=>({viewport:document.documentElement.clientWidth,content:document.documentElement.scrollWidth}));
      unwrappedDetails=true;await page.setViewportSize({width:320,height:900});
      await page.goto('https://classic.example/connection-explorer.html#case=25');await page.reload();
      await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===2);
      const before=await pageWidth();
      assert.ok(before.content>before.viewport,'unwrapped long inspector text reproduces page-wide overflow');
      console.log('PASS: unwrapped inspector baseline reproduces horizontal page overflow at 320px: '+before.content+'px content.');
      unwrappedDetails=false;
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});await page.reload();
        await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===2);
        await page.locator('#search').fill('Long investigation');
        await page.locator('#search').press('Tab');await page.keyboard.press('Enter');
        assert.equal(await page.locator('#detail h2').textContent(),longCaseTitle);
        assert.equal(await page.locator('#detail p:not(.case-context)').textContent(),longSummary);
        assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
        assert.ok(await page.locator('#detail').evaluate(el=>el.scrollWidth<=el.clientWidth),'complete case title and summary wrap without clipping');
        let size=await pageWidth();assert.ok(size.content<=size.viewport,'case selection confirmation fits the page');
        await page.keyboard.press('Escape');await page.keyboard.press('Tab');await page.keyboard.press('Enter');
        assert.equal(await page.locator('#detail h2').textContent(),longSourceTitle);
        assert.equal(await page.locator('#citationContext').textContent(),'Citation 1 of 1 in '+longCaseTitle+' · Case #25.');assert.ok(await page.locator('#citationContext').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'full long case context wraps without clipping');
        assert.ok((await page.locator('#detail p:not(.citation-context)').first().textContent()).includes(longPublisher));
        assert.ok(await page.locator('#detail').evaluate(el=>el.scrollWidth<=el.clientWidth),'complete source title and publisher wrap');
        size=await pageWidth();assert.ok(size.content<=size.viewport,'source inspector fits the page');
        await page.keyboard.press('Tab');
        assert.equal(await page.locator('#detail a').evaluate(el=>el===document.activeElement),true,'source URL remains the next keyboard stop');
        assert.equal(await page.locator('#detail a').getAttribute('href'),'https://records.example/long-record');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#graph .node').nth(1).evaluate(el=>el===document.activeElement),true,'Escape returns to the source card');
      }
      console.log('PASS: long case/source headings, summaries, publishers and search confirmations reflow without page overflow at 320/768/1280px; full text, indexed URL, keyboard focus, Tab and Escape are preserved.');
      console.log('PASS: source inspector visibly identifies citation position/total and case; native heading description retains exact context for repeated/untitled/blocked/tail records, long case text wraps, and case inspection/navigation clear stale source context at 320/768/1280px.');
      await page.goto('https://classic.example/connection-explorer.html#case=24');
      await page.waitForFunction(()=>document.querySelectorAll('#graph .node').length===2);
      const idSearchRequests=caseRequests;
      assert.equal(await page.locator('#searchHelp').textContent(),'Search by title or exact case ID, such as #42. From the diagram, citation list or details, Ctrl+K (Command+K on Mac) focuses search. From search results, Escape returns to search.');
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        assert.ok(await page.locator('#searchHelp').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'persistent search instructions wrap');
        for(const query of ['24','#24','Case #24','case 24']) {
          await page.locator('#search').fill(query);
          const result=page.locator('#results').getByRole('button',{name:duplicateTitle+' · Case #24',exact:true});
          assert.equal(await page.locator('#results button').count(),1,'exact ID distinguishes equal-title records');
          assert.equal(await page.locator('#search-status').textContent(),'1 matching published case.');
          await page.locator('#search').press('Tab');
          assert.equal(await result.evaluate(el=>el===document.activeElement),true);
          await page.keyboard.press('Enter');
          await page.waitForFunction(()=>location.hash==='#case=24');
          assert.equal(await page.locator('#detail p:not(.case-context)').textContent(),'Second distinct record');
          assert.equal((await page.locator('#graph .node').nth(1).getAttribute('aria-label')).replace(/ · Citation \d+ of \d+$/,''),'Second distinct source');
          assert.equal(await page.locator('#detail h2').evaluate(el=>el===document.activeElement),true);
          await page.keyboard.press('Escape');
          assert.equal(await page.locator('#graph .node').first().evaluate(el=>el===document.activeElement),true);
        }
        await page.locator('#search').fill('#2');
        assert.equal(await page.locator('#results button').count(),1,'ID prefixes do not match unrelated IDs');
        assert.equal(await page.locator('#results button').textContent(),'Related fixture investigation · Case #2');
        await page.locator('#search').fill('#240');
        assert.equal(await page.locator('#results button').count(),0,'partial or unknown IDs do not fetch or fabricate a case');
        assert.equal(await page.locator('#search-status').textContent(),'No matching published cases. Try another title or case ID.');
        await page.locator('#search').fill('2');
        assert.equal(await page.locator('#results').getByRole('button',{name:'Related fixture investigation · Case #2',exact:true}).count(),1);
        assert.equal(await page.locator('#results').getByRole('button',{name:'SearchMatch 2 · Case #4',exact:true}).count(),1,'numeric text retains existing title matches');
        await page.locator('#search').fill('Duplicate investigation');
        assert.equal(await page.locator('#results button').count(),2,'title matching still keeps equal-title records separate');
        assert.equal(await page.locator('#detail p:not(.case-context)').textContent(),'Second distinct record','query changes do not navigate');
        assert.equal(new URL(page.url()).hash,'#case=24');
      }
      assert.equal(caseRequests,idSearchRequests,'ID queries only search the loaded public index');
      console.log('PASS: exact bare/#/Case-ID queries find and keyboard-open the correct equal-title record at 320/768/1280px with heading focus and Escape return; persistent instructions wrap, ID prefixes do not match other IDs, numeric title matches and existing title/selection behavior remain intact.');
      rejectCases=true;await page.reload();
      await page.waitForFunction(()=>document.querySelector('#search-status').textContent.includes('unavailable'));
      assert.equal(await page.title(),'Connection unavailable | Evidence Atlas');await expectInspectorName('Connection unavailable');
      assert.equal(await page.locator('#search').isDisabled(),true);
      assert.equal(await page.locator('#search-status').textContent(),'Published case search is unavailable. Retry loading investigations.');
      assert.equal(await page.locator('#graph').evaluate(el=>{const event=new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true,cancelable:true});el.dispatchEvent(event);return event.defaultPrevented}),false,'unavailable search shortcut is not intercepted');
      assert.equal(await page.locator('#results button').count(),0);
      assert.equal(await page.locator('#graph .node').count(),0,'failure does not fabricate records');
      assert.match(await page.locator('#status').textContent(),/Could not load the public investigation data/);
      assert.equal(await page.locator('#retryLoad').isVisible(),true);
      const failedRequests=caseRequests;
      await page.locator('#retryLoad').press('Enter');
      await page.waitForFunction(()=>document.querySelector('#retryLoad').getAttribute('aria-disabled')===null);
      assert.equal(caseRequests,failedRequests+1);
      assert.equal(await page.locator('#retryLoad').isVisible(),true,'failed retry remains actionable');
      assert.equal(await page.locator('#retryLoad').evaluate(el=>el===document.activeElement),true);
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        rejectCases=true;await page.reload();
        await page.waitForFunction(()=>document.querySelector('#retryLoad').hidden===false);
        await page.locator('#newCase').click();await page.locator('#draftTitle').fill('Preserve unfinished retry draft');
        const draftStorage=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1'));
        await skipToSearch('retryLoad');
        rejectCases=false;pauseCases=true;
        const retryPaused=new Promise(resolve=>casesPaused=resolve),beforeRequests=caseRequests;
        await page.locator('#retryLoad').press('Enter');await retryPaused;
        assert.equal(await page.title(),'Loading investigations | Evidence Atlas','retry clears stale error title');
        assert.equal(await page.locator('#retryLoad').getAttribute('aria-disabled'),'true');
        assert.equal(await page.locator('#retryLoad').textContent(),'Retrying…');
        assert.equal(await page.locator('#retryLoad').evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Enter');assert.equal(caseRequests,beforeRequests+1,'busy retries do not duplicate requests');
        pauseCases=false;releaseCases();
        await page.waitForFunction(()=>!document.querySelector('#search').disabled);
        assert.equal(await page.locator('#retryLoad').isVisible(),false);
        assert.equal(await page.locator('#search').evaluate(el=>el===document.activeElement),true);
        assert.equal(new URL(page.url()).hash,'#case=24');
        assert.equal(await page.title(),'Case #24: '+duplicateTitle+' | Evidence Atlas','recovery restores exact public investigation title');
        assert.equal(await page.locator('#graph .node').count(),2,'recovery restores actual indexed case/source only');
        assert.equal((await page.locator('#graph .node').nth(1).getAttribute('aria-label')).replace(/ · Citation \d+ of \d+$/,''),'Second distinct source');
        assert.equal(await page.locator('#draftTitle').inputValue(),'Preserve unfinished retry draft');
        assert.equal(await page.locator('#draftForm').isVisible(),true);
        assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),draftStorage);
        await page.locator('#cancelDraft').click();
      }
      console.log('PASS: failed retry remains actionable; native keyboard recovery, busy request guard and exact case/source restoration work at 320/768/1280px without page reload or changing unfinished/private draft storage.');
      await page.clock.install();
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});
        for(const stalled of ['cases','references']) {
          const failed=page.waitForEvent('requestfailed',{predicate:r=>stalled==='cases'?r.url().includes('/api/cases'):r.url().endsWith('/paper-trails-data.json')});
          let waiting;
          if(stalled==='cases'){pauseCases=true;waiting=new Promise(resolve=>casesPaused=resolve)}
          else{pauseRefs=true;waiting=new Promise(resolve=>refsPaused=resolve)}
          await page.reload();await waiting;
          await page.locator('#newCase').click();await page.locator('#draftTitle').fill('Keep stalled-load draft');
          const stored=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1'));
          await page.clock.fastForward(15001);await failed;
          await page.waitForFunction(()=>!document.querySelector('#retryLoad').hidden);
          assert.match(await page.locator('#status').textContent(),/did not respond within 15 seconds/);
          assert.equal(await page.locator('#search').isDisabled(),true);
          assert.equal(await page.locator('#graph .node').count(),0,'timeout does not expose stale or invented records');
          assert.equal(await page.locator('#retryLoad').getAttribute('aria-disabled'),null,'timeout releases the in-flight guard');
          assert.equal(await page.locator('#draftTitle').inputValue(),'Keep stalled-load draft');
          assert.equal(await page.locator('#draftTitle').evaluate(el=>el===document.activeElement),true,'timeout does not steal focus from unfinished draft');
          if(stalled==='cases'){pauseCases=false;releaseCases()}
          else{pauseRefs=false;releaseRefs()}
          await page.locator('#retryLoad').press('Enter');
          await page.waitForFunction(()=>!document.querySelector('#search').disabled);
          assert.equal(await page.locator('#search').evaluate(el=>el===document.activeElement),true);
          assert.equal(new URL(page.url()).hash,'#case=24');
          assert.equal(await page.locator('#graph .node').count(),2);
          assert.equal((await page.locator('#graph .node').nth(1).getAttribute('aria-label')).replace(/ · Citation \d+ of \d+$/,''),'Second distinct source');
          assert.equal(await page.locator('#draftTitle').inputValue(),'Keep stalled-load draft');
          assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),stored);
          await page.clock.fastForward(15001);
          assert.equal(await page.locator('#search').isDisabled(),false,'completed attempt clears its deadline');
          assert.equal(await page.locator('#retryLoad').isVisible(),false);
          await page.locator('#cancelDraft').click();
        }
      }
      console.log('PASS: stalled case and citation requests abort after the 15-second deadline at 320/768/1280px (virtual browser clock), expose Retry without stale records, retain draft text/storage/focus, and native Enter restores the exact case/source with search focus; successful-load deadlines are cleared.');
      rejectCases=false;const emptyCaseSnapshot=cases.splice(0);
      for(const width of [320,768,1280]) {
        await page.setViewportSize({width,height:900});await page.reload();
        await page.waitForFunction(()=>document.querySelector('#detail h2').textContent==='No published investigations');assert.equal(await page.title(),'No published investigations | Evidence Atlas');await expectInspectorName('No published investigations');
        assert.equal(await page.locator('#search').isDisabled(),true,'empty index cannot offer misleading searches');
        assert.equal(await page.locator('#search-status').textContent(),'No published cases available. Retry loading investigations.');
        assert.equal(await page.locator('#search-status').getAttribute('role'),'status');
        assert.equal(await page.locator('#status').textContent(),'No published cases available.');
        assert.equal(await page.locator('#results button').count(),0);assert.equal(await page.locator('#graph .node').count(),0);
        assert.equal(await page.locator('#allSources').isVisible(),false);assert.equal(await page.locator('#citationContext').count(),0);
        assert.match(await page.locator('#detail').textContent(),/private drafts remain available/);
        assert.doesNotMatch(await page.locator('#detail').textContent(),/Connection unavailable|How to explore/);
        assert.ok(await page.locator('#detail').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth),'empty guidance wraps');
        const retry=page.locator('#retryLoad'),hash=new URL(page.url()).hash;
        assert.equal(await retry.isVisible(),true);await skipToSearch('retryLoad');
        await page.getByRole('link',{name:'New Evidence Board',exact:true}).press('Tab');assert.equal(await keyboardSummary.evaluate(el=>el===document.activeElement),true,'empty index retains the keyboard guide');
        await keyboardSummary.press('Tab');assert.equal(await retry.evaluate(el=>el===document.activeElement),true,'native Tab skips disabled search and reaches empty-index retry');
        pauseCases=true;const emptyRetryPaused=new Promise(resolve=>casesPaused=resolve),before=caseRequests;
        await retry.press('Space');await emptyRetryPaused;await page.keyboard.press('Space');
        assert.equal(caseRequests,before+1,'busy empty-index retry does not duplicate requests');
        pauseCases=false;releaseCases();
        await page.waitForFunction(()=>document.querySelector('#retryLoad').getAttribute('aria-disabled')===null);
        assert.equal(await page.locator('#detail h2').textContent(),'No published investigations');assert.equal(await retry.evaluate(el=>el===document.activeElement),true,'repeated empty result retains actionable retry focus');
        assert.equal(await page.locator('#search').isDisabled(),true);
        await page.locator('#newCase').click();await page.locator('#draftTitle').fill('Keep empty-index draft');await page.locator('#draftNotes').fill('Keep unfinished research notes');
        const stored=await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1'));
        cases.push(...emptyCaseSnapshot);pauseCases=true;const recoveryPaused=new Promise(resolve=>casesPaused=resolve),beforeRecovery=caseRequests;
        await retry.press('Enter');await recoveryPaused;
        assert.equal(await page.title(),'Loading investigations | Evidence Atlas');
        assert.equal(await retry.getAttribute('aria-disabled'),'true');assert.equal(await page.locator('#draftTitle').inputValue(),'Keep empty-index draft');
        pauseCases=false;releaseCases();await page.waitForFunction(()=>!document.querySelector('#search').disabled);
        assert.equal(caseRequests,beforeRecovery+1);assert.equal(await retry.isVisible(),false);assert.equal(await page.locator('#search').evaluate(el=>el===document.activeElement),true);
        assert.equal(await page.title(),'Case #24: '+duplicateTitle+' | Evidence Atlas');
        assert.equal(new URL(page.url()).hash,hash);assert.equal(hash,'#case=24');assert.equal(await page.locator('#graph .node').count(),2,'recovery restores exact requested published case/source');
        assert.equal((await page.locator('#graph .node').nth(1).getAttribute('aria-label')).replace(/ · Citation \d+ of \d+$/,''),'Second distinct source');
        assert.equal(await page.locator('#draftTitle').inputValue(),'Keep empty-index draft');assert.equal(await page.locator('#draftNotes').inputValue(),'Keep unfinished research notes');assert.equal(await page.locator('#draftForm').isVisible(),true);
        assert.equal(await page.evaluate(()=>localStorage.getItem('evidence-atlas-connection-drafts-v1')),stored,'empty-index recovery never writes private drafts');
        await page.locator('#cancelDraft').click();cases.splice(0);
      }
      cases.push(...emptyCaseSnapshot);
      console.log('PASS: successful empty index has explicit non-error guidance, disabled search and native Tab/Space/Enter retry at 320/768/1280px; repeated empty results keep retry focus, busy retries deduplicate, and later recovery restores exact case/source/search focus without reload or lost draft text/storage.');
      console.log('PASS: loading, unavailable and empty published-data states stay distinct; search counts, 15-of-20 truncation, no-match and selected-case feedback work at 320/768/1280px without query updates stealing focus or changing the case.');
      console.log('PASS: native document titles identify initial/search/history investigations and preserve owning case during source inspection; loading, unavailable-link, empty-index, connection-error and retry recovery titles pass without private draft text at 320/768/1280px.');
      console.log('PASS: named group exposes all case/source buttons; native Tab, Enter/Space inspection and Tab exit work at 320/768/1280px.');
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
    await context.close();
  }
  const touch=await browser.newPage({viewport:{width:320,height:900},hasTouch:true});
  const touchUnexpected=[],touchErrors=[];touch.on('pageerror',e=>touchErrors.push(e.message));
  await touch.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin==='https://classic.example'&&u.pathname==='/connection-explorer.html')return route.fulfill({contentType:'text/html',body:original});
    if(u.origin==='https://classic.example'&&u.pathname==='/paper-trails-data.json')return route.fulfill({json:{references:[]}});
    if(u.hostname==='nxlffnplqdobfqxogmxo.supabase.co'&&u.pathname==='/functions/v1/evidence-atlas/api/cases')return route.fulfill({json:[{id:1,title:'Touch fixture'}],headers:{'access-control-allow-origin':'*'}});
    if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
    touchUnexpected.push(u.href);return route.abort();
  });
  await touch.goto('https://classic.example/connection-explorer.html');await touch.waitForFunction(()=>document.querySelectorAll('#graph .node').length===1);
  const touchCards=await diagramMarkup(touch),touchHash=new URL(touch.url()).hash;
  await touch.locator('#graph .node').tap();
  await touch.getByRole('button',{name:'Return to diagram card',exact:true}).tap();
  assert.equal(await touch.locator('#graph .node').evaluate(el=>el===document.activeElement),true,'native emulated touch return restores diagram card focus');
  assert.ok(await touch.locator('#graph .node').evaluate(el=>{const r=el.querySelector('rect').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}),'touch return reveals card');
  assert.equal(await touch.locator('#graph').getAttribute('viewBox'),'0 0 760 520');assert.equal(await diagramMarkup(touch),touchCards);assert.equal(new URL(touch.url()).hash,touchHash);
  console.log('PASS: phone emulated touch inspects a card and activates visible Return, restoring the exact card and preserving view/evidence/case.');
  await touch.locator('#search').fill('Touch');await touch.getByRole('button',{name:'Clear search',exact:true}).tap();
  assert.equal(await touch.locator('#search').inputValue(),'');assert.equal(await touch.locator('#search').evaluate(el=>el===document.activeElement),true);assert.equal(await diagramMarkup(touch),touchCards);assert.equal(new URL(touch.url()).hash,touchHash);
  console.log('PASS: phone emulated touch Clear search resets input with focus return while preserving the current graph/case.');
  for(const [id,expected] of [['zoomIn','76 52 608 416'],['zoomOut','0 0 760 520'],['zoomIn','76 52 608 416'],['resetView','0 0 760 520']]) {
    await touch.locator('#'+id).tap();
    assert.equal(await touch.locator('#graph').getAttribute('viewBox'),expected,'touch '+id+' changes only the view');
    assert.equal(await diagramMarkup(touch),touchCards);assert.equal(new URL(touch.url()).hash,touchHash);
  }
  console.log('PASS: phone emulated touch activates enlarged Zoom in/out and Reset controls with exact view changes, retaining case identity and card coordinates/content.');
  await touch.locator('#graph').scrollIntoViewIfNeeded();
  const touchBox=await touch.locator('#graph').boundingBox(),tx=touchBox.x+12,ty=touchBox.y+12;
  const touchSession=await touch.context().newCDPSession(touch);
  const sendTouches=async(type,points)=>{await touchSession.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([id,x,y])=>({id,x,y}))});await touch.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))};
  await touch.evaluate(()=>{window.diagramTouchCancels=0;document.querySelector('#graph').addEventListener('pointercancel',e=>{if(e.isTrusted)window.diagramTouchCancels++})});
  await sendTouches('touchStart',[[1,tx,ty]]);
  await sendTouches('touchMove',[[1,tx+10,ty+5]]);
  const primaryView=(await touch.locator('#graph').getAttribute('viewBox')).split(' ').map(Number);
  assert.notEqual(primaryView[0],0,'single primary touch pans');
  await sendTouches('touchStart',[[1,tx+10,ty+5],[2,tx+60,ty+30]]);
  await sendTouches('touchMove',[[1,tx+10,ty+5],[2,tx+80,ty+40]]);
  assert.deepEqual((await touch.locator('#graph').getAttribute('viewBox')).split(' ').map(Number),primaryView,'second touch does not take over active pan');
  await sendTouches('touchMove',[[1,tx+20,ty+10],[2,tx+80,ty+40]]);
  const continued=(await touch.locator('#graph').getAttribute('viewBox')).split(' ').map(Number);
  assert.deepEqual(continued,primaryView,'browser pinch takeover stops the diagram drag');
  assert.ok(await touch.evaluate(()=>window.diagramTouchCancels)>0,'native browser pointer cancellation reaches the drag handler');
  await sendTouches('touchEnd',[]);
  assert.equal(await diagramMarkup(touch),touchCards);assert.equal(new URL(touch.url()).hash,touchHash);
  await touch.locator('#resetView').tap();
  const freshBox=await touch.locator('#graph').boundingBox();
  await sendTouches('touchStart',[[3,freshBox.x+12,freshBox.y+12]]);await sendTouches('touchMove',[[3,freshBox.x+32,freshBox.y+22]]);
  assert.notEqual((await touch.locator('#graph').getAttribute('viewBox')).split(' ').map(Number)[0],0,'fresh single-finger drag works after browser cancellation');await sendTouches('touchEnd',[]);await touch.locator('#resetView').tap();
  console.log('PASS: browser-injected single touch pans; two-finger browser takeover triggers trusted pointercancel and stops stale diagram movement; a fresh single-finger drag and Reset recover while evidence/case identity stay intact.');
  await touch.locator('#panTools summary').tap();
  for(const [id,x,y] of [['panRight',76,0],['panDown',76,52],['panLeft',0,52],['panUp',0,0]]) {
    await touch.locator('#'+id).tap();
    const v=(await touch.locator('#graph').getAttribute('viewBox')).split(' ').map(Number);
    assert.deepEqual(v,[x,y,760,520]);
  }
  await touch.locator('#panLeft').tap();await touch.locator('#resetView').tap();assert.equal(await touch.locator('#graph').getAttribute('viewBox'),'0 0 760 520');
  await touch.locator('#panTools summary').tap();assert.equal(await touch.locator('#panLeft').isVisible(),false);
  assert.deepEqual(touchUnexpected,[]);assert.deepEqual(touchErrors,[]);await touch.close();
  console.log('PASS: emulated touch taps open movement controls, pan in four directions without dragging, Reset and collapse at phone width; no production requests or page errors.');
  console.log('PASS: no uncaught page errors or requests outside intercepted public fixtures.');
} finally {await browser.close();}
