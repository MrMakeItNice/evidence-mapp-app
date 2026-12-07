// Run: node --test tests/global-search-rabbit-topics.test.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

const html = readFileSync(join(__dirname, '..', 'global-search.html'), 'utf8');
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(match => match[1]);
const settle = () => new Promise(resolve => setImmediate(resolve));
const topic = (id, overrides = {}) => ({id, title: 'Topic ' + id, category: 'Technology',
  status: 'Unverified', summary: 'Research question ' + id, tags: [], ...overrides});
const catalog = topics => ({ok: true, json: async () => ({topics})});

function page({query = '', topics = [], loadCatalog} = {}) {
  const nodes = new Map(), calls = [], timers = new Map();
  let nextTimer = 0;
  const document = {activeElement: null};
  class Element {
    constructor(tag) { this.tag = tag; this.children = []; this.value = ''; this.handlers = {};
      this.attributes = {}; this.hidden = false; this.disabled = false; this._text = ''; }
    set textContent(value) { this._text = String(value); this.children = []; }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
    set innerHTML(_) { throw Error('Catalog content must not be parsed as HTML'); }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this._text = ''; this.children = children; }
    setAttribute(name, value) { this.attributes[name] = value; }
    addEventListener(name, handler) { (this.handlers[name] ||= []).push(handler); }
    fire(name) { const event = {preventDefault() {}}; for (const handler of this.handlers[name] || []) handler(event); }
    focus() { document.activeElement = this; }
    setCustomValidity(value) { this.validationMessage = value; }
    reportValidity() { return !this.validationMessage; }
  }
  const get = id => { if (!nodes.has(id)) nodes.set(id, new Element('div')); return nodes.get(id); };
  document.getElementById = get;
  document.createElement = tag => new Element(tag);
  const fetch = async (url, options) => {
    calls.push({url: String(url), options});
    if (String(url).includes('/api/cases')) return {ok: true, json: async () => [{id: 1, title: 'Published surveillance case', category: 'Research'}]};
    if (String(url) === './rabbit-hole-topics-2026.json') return loadCatalog ? loadCatalog(options) : catalog(topics);
    if (String(url).startsWith('https://api.openalex.org/')) return {ok: true, json: async () => ({results: []})};
    if (String(url).startsWith('https://api.crossref.org/')) return {ok: true, json: async () => ({message: {items: []}})};
    throw Error('Unexpected fetch: ' + url);
  };
  vm.runInNewContext(scripts.join('\n'), {document, fetch, location: {search: query ? '?q=' + encodeURIComponent(query) : '',
    href: 'https://atlas.example/global-search.html' + (query ? '?q=' + encodeURIComponent(query) : '')},
    history: {replaceState() {}}, URL, URLSearchParams, AbortController,
    setTimeout(fn, ms) { const id = ++nextTimer; timers.set(id, {fn, ms}); return id; },
    clearTimeout(id) { timers.delete(id); }});
  return {get, calls, timers, document,
    submit(value) { get('q').value = value; get('search').fire('submit'); },
    clear() { get('clear-search').fire('click'); },
    topicText: () => get('rabbit-search-results').textContent,
    status: () => get('rabbit-search-status').textContent,
    scholarlyCalls: () => calls.filter(call => /api\.(openalex|crossref)\.org/.test(call.url))};
}

test('both scripts keep prefilled and unsent terms out of scholarly requests and search topics separately', async () => {
  const p = page({query: 'surveillance', topics: [topic('home-microphones', {title: 'Home microphones', tags: ['surveillance']})]});
  await settle();
  assert.equal(p.calls.length, 2, 'only the existing public case API and same-origin catalog load on arrival');
  assert.equal(p.calls[1].url, './rabbit-hole-topics-2026.json');
  assert.equal(p.scholarlyCalls().length, 0);
  assert.match(p.topicText(), /Home microphones/);
  assert.match(p.topicText(), /Rabbit Hole topic · Broader claim: Unverified/);
  assert.doesNotMatch(p.get('results').textContent, /Home microphones/);
  assert.doesNotMatch(p.topicText(), /Published surveillance case/);
  const row = p.get('rabbit-search-results').children[0];
  assert.equal(row.children[1].children[0].href, './rabbit-hole.html#home-microphones');
  p.get('q').value = 'Unsent'; p.get('q').fire('input'); await settle();
  assert.equal(p.calls.length, 2);
  p.submit('Home microphones'); await settle();
  assert.equal(p.scholarlyCalls().length, 2);
  assert.ok(p.scholarlyCalls().every(call => !call.url.includes('surveillance') && !call.url.includes('Unsent')));
  assert.equal(p.calls.filter(call => call.url.includes('rabbit-hole-topics')).length, 1);
  p.clear(); await settle();
  assert.equal(p.topicText(), '');
  assert.match(p.status(), /1 Rabbit Hole topics loaded/);
  assert.equal(p.scholarlyCalls().length, 2);
});

test('late topic loads follow the submitted term and never restore cleared or unsent searches', async () => {
  for (const clear of [false, true]) {
    let resolve;
    const pending = new Promise(done => { resolve = done; });
    const p = page({query: 'Original', loadCatalog: () => pending});
    p.submit('Latest');
    p.get('q').value = 'Unsent';
    if (clear) p.clear();
    resolve(catalog([topic('original'), topic('latest'), topic('unsent')]));
    await settle();
    assert.equal(p.get('q').value, clear ? '' : 'Unsent');
    if (clear) assert.equal(p.topicText(), '');
    else { assert.match(p.topicText(), /Topic latest/); assert.doesNotMatch(p.topicText(), /Topic original|Topic unsent/); }
  }
});

test('load failures remain unavailable and a successful retry restores current matches without external resubmission', async () => {
  let attempts = 0;
  const p = page({query: 'privacy', loadCatalog: () => ++attempts === 1 ? {ok: false} : catalog([topic('privacy')])});
  await settle();
  assert.match(p.status(), /unavailable/);
  assert.doesNotMatch(p.status(), /No matching|0 matching/);
  assert.equal(p.get('retry-rabbit-search').hidden, false);
  p.get('q').value = 'Unsent';
  p.get('retry-rabbit-search').focus();
  p.get('retry-rabbit-search').fire('click');
  await settle();
  assert.equal(p.scholarlyCalls().length, 0);
  assert.match(p.topicText(), /Topic privacy/);
  assert.equal(p.get('q').value, 'Unsent');
  assert.equal(p.get('retry-rabbit-search').hidden, true);
  assert.equal(p.document.activeElement, p.get('rabbit-search-status'));
});

test('topic pagination exposes every matching entry and resets without changing evidence labels', async () => {
  const p = page({query: 'topic', topics: Array.from({length: 50}, (_, i) => topic('topic-' + i))});
  await settle();
  assert.equal(p.get('rabbit-search-results').children.length, 15);
  assert.match(p.status(), /50 matching topics.*Showing 15 of 50/);
  p.get('q').value = 'Unsent';
  while (!p.get('more-rabbit-search').hidden) {
    const prior = p.get('rabbit-search-results').children.length;
    p.get('more-rabbit-search').focus();
    p.get('more-rabbit-search').fire('click');
    assert.equal(p.document.activeElement, p.get('rabbit-search-results').children[prior].children[1].children[0]);
  }
  const links = p.get('rabbit-search-results').children.map(row => row.children[1].children[0].href);
  assert.equal(links.length, 50); assert.equal(new Set(links).size, 50);
  assert.equal(p.scholarlyCalls().length, 0);
  assert.equal(p.get('q').value, 'Unsent');
  p.clear();
  assert.equal(p.get('rabbit-search-results').children.length, 0);
  assert.equal(p.get('more-rabbit-search').hidden, true);
});

test('unsafe identities, unexpected labels and malformed data do not become search results', async () => {
  for (const topics of [[topic('javascript:alert(1)')], [topic('duplicate'), topic('duplicate')],
    [topic('inflated', {status: 'Established'})], [topic('bad-tags', {tags: {}})]]) {
    const p = page({query: 'topic', topics}); await settle();
    assert.match(p.status(), /unavailable/);
    assert.equal(p.topicText(), '');
  }
  const p = page({query: 'markup', topics: [topic('markup', {title: '<img src=x onerror=alert(1)> markup'})]});
  await settle();
  assert.match(p.topicText(), /<img src=x onerror=alert\(1\)> markup/);
  assert.equal(p.get('rabbit-search-results').children[0].children[1].children.length, 1);
});

test('catalog timeout covers the response body and offers retry without false empty results', async () => {
  const p = page({loadCatalog: ({signal}) => ({ok: true, json: () => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(Error('aborted')), {once: true});
  })})});
  await settle();
  assert.equal(p.timers.size, 1, 'case request completed; catalog body deadline remains active');
  [...p.timers.values()][0].fn();
  await settle();
  assert.match(p.status(), /timed out/);
  assert.doesNotMatch(p.status(), /No matching|0 matching/);
  assert.equal(p.get('retry-rabbit-search').hidden, false);
  assert.equal(p.timers.size, 0);
});
