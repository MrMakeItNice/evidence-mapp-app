import {validatePublicMediaExport,selectMedia,pacificDay,pacificRefreshWindow,mediaFeedFreshness} from './media-tracker.mjs';
function pacificTimestamp(value){
  return new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Los_Angeles'}).format(new Date(value))+' Pacific';
}
export function publicationDateLabel(r){
  if(r.published_at)return 'Published: '+pacificTimestamp(r.published_at);
  return r.published_date_reported?'Publisher-reported date: '+r.published_date_reported+' · Time/time zone unavailable; not counted in Pacific daily totals':'Publication date and timestamp unavailable';
}
// Never query pending/private Supabase records. Only a separately cleared, same-origin export may be consumed.
export function mountMediaTracker(document,{fetcher=globalThis.fetch,now=()=>new Date()}={}){
  const $=id=>document.getElementById(id);
  const form=$('media-search'),query=$('media-query'),country=$('media-country'),language=$('media-language'),outlet=$('media-outlet'),mapMode=$('media-map-mode'),headlines=$('media-headline-mode');
  const status=$('media-status'),detail=$('media-detail'),results=$('media-results'),clusters=$('media-clusters'),outlets=$('media-outlet-list');
  const daySearch=$('media-day-search');
  let previewReturnTo=query;
  let feed=null,view=null,submitted='',browseAll=false,generation=0,focusHandler=()=>{},viewHandler=()=>{};
  const mode=()=>mapMode.value;
  const refreshKey=()=>pacificDay(now())+'|'+pacificRefreshWindow(now());
  let lastRefresh=0,lastRefreshKey='';
  const make=(tag,content)=>{const el=document.createElement(tag);if(content!==undefined)el.textContent=content;return el;};
  // Optional methodology stays available without filling the novice entry view or live status.
  const coverage=make('p');coverage.id='media-coverage';
  const coverageDetails=make('details');coverageDetails.id='media-coverage-details';coverageDetails.hidden=true;
  coverageDetails.append(make('summary','About this news feed'),coverage);status.after(coverageDetails);
  // Keep the purpose/outlet, and expose the parsed host without echoing paths or queries.
  const link=(url,label)=>{const el=make('a',label.replace(' (new tab)',' · '+new URL(url).hostname+' (new tab)'));el.href=url;el.target='_blank';el.rel='noopener noreferrer';return el;};
  const button=(label,fn)=>{const el=make('button',label);el.type='button';el.addEventListener('click',fn);return el;};
  const locFor=r=>mode()==='event'?r.event_location:r.publisher_location;
  const headline=r=>headlines.value==='translated'&&r.headline_translated?r.headline_translated:r.headline_original;
  const toneCounts=c=>Object.entries(c.counts).filter(([,v])=>v).map(([k,v])=>k+': '+v).join(' · ');
  function closeDetail(){
    if(previewReturnTo.getAttribute('aria-controls')===detail.id)previewReturnTo.setAttribute('aria-expanded','false');
    detail.hidden=true;detail.removeAttribute('aria-labelledby');detail.replaceChildren();
  }
  function togglePreview(trigger,open){
    if(previewReturnTo===trigger&&!detail.hidden)dismissDetail();else open();
  }
  function dismissDetail(){
    const target=previewReturnTo.isConnected?(previewReturnTo.closest('details:not([open])')?.querySelector('summary')||previewReturnTo):query;
    closeDetail();(target.getClientRects().length?target:query).focus();
  }
  detail.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing&&!detail.hidden){e.preventDefault();e.stopPropagation();dismissDetail();}});
  function article(r,full=false){
    const node=make('article');const heading=make('h4',headline(r));heading.dir='auto';heading.lang=headlines.value==='translated'&&r.headline_translated?'':r.language;node.append(heading);
    node.append(make('p',r.author?'By '+r.author:'Author not supplied by index'));
    const metadata=make('p',[r.outlet,r.publisher_country||'Publisher country unavailable','Source language: '+languageLabel(r.language)].join(' · ')+' · ');
    const dateValue=r.published_at||r.published_date_reported;
    if(dateValue){const published=make('time',publicationDateLabel(r));published.dateTime=dateValue;published.title='Source date: '+dateValue;metadata.append(published);}
    else metadata.append(document.createTextNode(publicationDateLabel(r)));
    node.append(metadata);
    const originalLink=link(r.original_url,'Original article — '+r.outlet+' (new tab)');
    originalLink.setAttribute('aria-label',originalLink.textContent+' — '+heading.textContent);
    node.append(originalLink);
    if(r.correction_url){
      const correction=link(r.correction_url,'Correction source — '+r.outlet+' (new tab)');
      correction.setAttribute('aria-label',correction.textContent+' — '+heading.textContent);
      node.append(correction);
    }
    node.append(make('p',r.verification_label));
    node.append(link(r.attribution_url,'Attribution / content-use source (new tab)'));
    node.append(make('p','Reporting tone: '+r.tone+' — '+r.tone_rationale));
    if(headlines.value==='translated'&&r.headline_translated){
      const original=make('p','Original: '),originalHeadline=make('span',r.headline_original);
      originalHeadline.lang=r.language;originalHeadline.dir='auto';
      original.append(originalHeadline,document.createTextNode(' · Translation: '+r.translation_attribution));node.append(original);
    }
    const loc=locFor(r);
    node.append(make('p',loc?((mode()==='event'?'Event':'Publication')+' location: '+loc.label+' — '+loc.basis):'No sourced location in this map mode; no pin.'));
    if(full&&loc)node.append(link(loc.source_url,'Inspect location evidence (new tab)'),make('p','Displayed point: '+loc.lat+', '+loc.lon));
    if(full){if(r.publication_time_source_url)node.append(link(r.publication_time_source_url,'Inspect publication date/time source (new tab)'));else node.append(make('p','Separate publication date/time citation not supplied.'));}
    else {
      const inspect=button('Read story details',()=>togglePreview(inspect,()=>showStories([r],'Selected story',loc,inspect)));
      inspect.setAttribute('aria-controls',detail.id);inspect.setAttribute('aria-expanded','false');
      inspect.setAttribute('aria-label','Read story details: '+headline(r)+' — '+r.outlet);
      node.append(inspect);
    }
    return node;
  }
  function showStories(stories,title,loc,returnTo=query){
    closeDetail();previewReturnTo=returnTo;
    if(returnTo.getAttribute('aria-controls')===detail.id)returnTo.setAttribute('aria-expanded','true');
    const heading=make('h3',title);heading.id='media-detail-title';
    detail.replaceChildren(heading,button('Close story details',dismissDetail),...stories.map(r=>article(r,true)),button('Close story details',dismissDetail));
    if(stories.length===1)detail.querySelector('article h4').id='media-detail-story-title';
    detail.setAttribute('aria-labelledby',heading.id+(stories.length===1?' media-detail-story-title':''));
    detail.hidden=false;detail.focus();if(loc&&mode()!=='reviewed')focusHandler(loc);
  }
  function inspectClusters(items,returnTo=query){
    const unique=new Map();for(const cluster of items)for(const story of cluster.stories)unique.set(story.id,story);
    const first=items.length===1?items[0].stories[0]:null,loc=first?locFor(first):null;
    showStories([...unique.values()],items.length===1?'Reporting cluster · '+(loc?.label||'Mapped point')+' · '+toneCounts(items[0]):'Overlapping reporting clusters',null,returnTo);
  }
  function languageLabel(code){
    try{const name=new Intl.DisplayNames(['en'],{type:'language',fallback:'code'}).of(code);return name&&name!==code?name+' ('+code+')':code;}catch{return code;}
  }
  function populate(select,values,all,label=value=>value){
    const previous=select.value;select.replaceChildren();
    const first=make('option',all);first.value='';select.append(first);
    for(const value of [...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b))){const option=make('option',label(value));option.value=value;select.append(option);}
    if(previous&&![...select.options].some(o=>o.value===previous)){
      const option=make('option',label(previous)+' — not in current feed');option.value=previous;select.append(option);
    }
    select.value=previous;
  }
  function render(){
    // Keep a stable keyboard position when an update removes the focused news content.
    if([detail,results,clusters,outlets,daySearch].some(el=>el.contains(document.activeElement)))query.focus();
    closeDetail();results.replaceChildren();clusters.replaceChildren();outlets.replaceChildren();
    document.querySelector('.globe-area').dataset.mapMode=mode()==='reviewed'?'reviewed':'media';
    const tallies=[...document.querySelectorAll('.media-tallies [data-tone]')];
    daySearch.hidden=true;
    if(!feed){
      view=null;
      for(const row of tallies)row.querySelector('strong').textContent='—';
      $('media-result-total').textContent='';viewHandler(null,mode());return;
    }
    view=selectMedia(feed,{query:submitted,country:country.value,language:language.value,outlet:outlet.value,mode:mode()==='event'?'event':'publisher',allDates:browseAll,now:now()});
    if(!view.searching && feed.reports.some(r=>!r.published_at && r.published_date_reported===view.day)){
      daySearch.textContent='Search reports dated '+view.day;
      daySearch.hidden=false;
    }
    for(const row of tallies)row.querySelector('strong').textContent=String(view.counts[row.dataset.tone]);
    const freshness=mediaFeedFreshness(feed.checked_at,now());
    const freshnessText=freshness.state==='checked'?'Checked in latest briefing window':freshness.state==='stale'?'Not checked since latest briefing window':'Feed check time unconfirmed';
    status.textContent=(view.allDates?'All indexed dates':view.searching?'Search results across indexed dates':'Today: '+view.day+' (Pacific)')+' · '+view.reports.length+' indexed reports · '+view.unlocated.length+' without mapped location · '+view.undated.length+' without publication timestamp ('+view.dateOnly.length+' publisher-date-only). Feed checked: ';
    const checked=make('time',pacificTimestamp(feed.checked_at));checked.dateTime=feed.checked_at;checked.title='Export timestamp: '+feed.checked_at;
    status.append(checked,document.createTextNode('. Feed freshness: '+freshnessText+' ('+freshness.window+' Pacific); this does not establish coverage completeness.'));
    $('media-result-total').textContent='('+view.reports.length+')';
    for(const [name,count] of view.outlets)outlets.append(make('li',name+': '+count));
    for(const cluster of view.clusters){
      const item=make('li');const loc=locFor(cluster.stories[0]);
      const trigger=button('Inspect reporting: '+(loc?.label||'Mapped point')+' · '+cluster.stories.length+' indexed report'+(cluster.stories.length===1?'':'s')+' · '+toneCounts(cluster),()=>togglePreview(trigger,()=>{inspectClusters([cluster],trigger);if(mode()!=='reviewed')focusHandler(cluster);}));
      trigger.setAttribute('aria-controls',detail.id);trigger.setAttribute('aria-expanded','false');
      item.append(trigger);
      clusters.append(item);
    }
    const grouped=new Set();
    for(const [key,stories] of view.coverageGroups){
      const group=make('section');group.append(make('h3','Coverage: '+key));
      group.append(make('p','Compare attributed accounts; no claim-level conflict or corroboration is inferred.'));
      for(const r of stories){grouped.add(r.id);group.append(article(r));}results.append(group);
    }
    for(const r of view.reports)if(!grouped.has(r.id))results.append(article(r));
    if(!view.reports.length){
      results.append(make('p','No matching indexed reports in this limited feed; this is not evidence that no reports exist.'));
      if(feed.reports.length)results.append(button('Browse all indexed stories',()=>{
        query.value=submitted='';country.value=language.value=outlet.value='';browseAll=true;render();
        $('media-results-panel').open=true;$('media-results-panel').querySelector('summary').focus();
      }));
    }
    viewHandler(view,mode());
  }
  async function refresh(){
    lastRefresh=Date.now();lastRefreshKey=refreshKey();
    const request=++generation;feed=null;
    if(!coverageDetails.hidden)coverage.textContent='Updating coverage notes…';
    render();status.textContent='Loading public reporting feed; counts unavailable.';
    // Bound both the response headers and JSON body, so a stalled connection can be retried.
    const controller=new AbortController(),deadline=setTimeout(()=>controller.abort(),12000);
    try{
      const response=await fetcher('./public-media-reports.json',{cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});
      if(!response.ok)throw Error('Public media export unavailable');
      // Refuse malformed or uncleared raw exports rather than showing a partial, misleading sample.
      // Producer-side clearance is still required; browser checks cannot undo an exposure.
      const next=validatePublicMediaExport(await response.json());
      if(request!==generation)return;
      coverage.textContent=next.coverage_note;coverageDetails.hidden=false;
      feed=next;populate(country,feed.reports.map(r=>r.publisher_country),'All countries');populate(language,feed.reports.map(r=>r.language),'All languages',languageLabel);populate(outlet,feed.reports.map(r=>r.outlet),'All outlets');render();
    }catch(error){
      if(request!==generation)return;
      if(coverageDetails.contains(document.activeElement))$('media-refresh').focus();
      coverage.textContent='';coverageDetails.hidden=true;
      feed=null;render();
      status.textContent=controller.signal.aborted?'Public reporting feed timed out. Use Refresh feed to try again; counts unavailable.':'Public reporting feed unavailable. Use Refresh feed to try again; counts unavailable.';
    }
    finally{clearTimeout(deadline);}
  }
  daySearch.addEventListener('click',()=>{
    query.value=view.day;
    form.requestSubmit();
    $('media-results-panel').querySelector('summary').focus();
  });
  form.addEventListener('submit',e=>{e.preventDefault();browseAll=false;submitted=query.value;render();$('media-results-panel').open=true;});
  for(const control of [country,language,outlet])control.addEventListener('change',()=>{render();$('media-results-panel').open=true;});
  for(const control of [mapMode,headlines])control.addEventListener('change',render);
  $('media-clear').addEventListener('click',()=>{query.value='';submitted='';browseAll=false;country.value=language.value=outlet.value='';mapMode.value='publisher';render();focusHandler(null);query.focus();});
  $('media-refresh').addEventListener('click',refresh);
  // Re-fetch the cleared export at Pacific midnight or a 06:00/18:00 boundary while visible.
  // A briefing window is a refresh opportunity, not evidence that a new export exists.
  const refreshIfDue=(returning=false)=>{if(!document.hidden&&(refreshKey()!==lastRefreshKey||(returning&&Date.now()-lastRefresh>15*60*1000)))refresh();};
  document.addEventListener('visibilitychange',()=>refreshIfDue(true));
  document.defaultView?.setInterval(()=>refreshIfDue(),60*1000);
  // Adopt the last explicit early submission without overwriting later unsent edits.
  const pendingQuery=form.dataset.pendingQuery;
  delete form.dataset.pendingQuery;
  form.dataset.mediaReady='1';
  if(pendingQuery!==undefined){submitted=pendingQuery;$('media-results-panel').open=true;}
  refresh();
  return {mode,available:()=>!!feed,inspectClusters,subscribe(fn){viewHandler=fn;fn(view,mode());},onFocus(fn){focusHandler=fn;}};
}
