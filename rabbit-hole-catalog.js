(() => {
  'use strict';

  const status = document.getElementById('catalog-status');
  const output = document.getElementById('catalog-topics');
  const filters = document.getElementById('catalog-filters');
  const search = document.getElementById('topic-search');
  const category = document.getElementById('topic-category');
  const claimStatus = document.getElementById('topic-status');
  const retry = document.getElementById('catalog-retry');
  const clear = document.getElementById('topic-clear');
  if (!status || !output || !filters || !search || !category || !claimStatus || !retry || !clear) return;

  const allowedStatuses = new Set(['Unverified', 'Speculation', 'Disputed']);
  const relatedPages = new Set([
    'origins-and-reptilians.html', 'covid-investigation.html', 'jehovahs-witnesses.html',
    'religion-accountability.html', 'watchtower-authority-history.html', 'paper-trails.html',
    'global-search.html', 'connection-explorer.html', 'investigation-reader.html',
    'black-book-audit.html', 'discover.html', 'index.html', 'research-quality.html',
    'first-investigation-guide.html', 'shared-future.html', 'rabbit-hole.html', 'project-blue-beam.html'
  ]);
  let collection = null;
  let topics = [];
  let loading = false;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = String(text);
    if (className) node.className = className;
    return node;
  }

  function externalUrl(value) {
    if (typeof value !== 'string') return null;
    try {
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch {
      return null;
    }
  }

  function relatedUrl(value) {
    if (typeof value !== 'string' || !/^(?:\.\/)?[a-z0-9-]+\.html(?:[?#].*)?$/.test(value)) return null;
    try {
      const base = new URL('.', window.location.href);
      const url = new URL(value, base);
      const filename = url.pathname.slice(base.pathname.length);
      return url.origin === base.origin && url.pathname.startsWith(base.pathname) && relatedPages.has(filename) ? url.href : null;
    } catch {
      return null;
    }
  }

  function sourceLink(title, value) {
    const url = externalUrl(value);
    if (!url) return null;
    const link = element('a', title + ' ↗');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', title + ' (opens in a new tab)');
    return link;
  }

  function validate(data) {
    if (data?.schemaVersion !== 1 || !data.collection || !externalUrl(data.collection.source?.url) || !Array.isArray(data.topics) || !data.topics.length) {
      throw new Error('Unexpected topic data');
    }
    const ids = new Set();
    const numbers = new Set();
    for (const topic of data.topics) {
      if (!topic || typeof topic.id !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/.test(topic.id) || ids.has(topic.id) || !Number.isInteger(topic.sourceNumber) || topic.sourceNumber < 1 || numbers.has(topic.sourceNumber) || !allowedStatuses.has(topic.status)) {
        throw new Error('Invalid topic identity or status');
      }
      for (const field of ['title', 'category', 'summary', 'assessment', 'question']) {
        if (typeof topic[field] !== 'string' || !topic[field].trim()) throw new Error('Missing topic text');
      }
      if (!Array.isArray(topic.tags) || !topic.tags.every(tag => typeof tag === 'string') || !Array.isArray(topic.sources) || !Array.isArray(topic.related)) throw new Error('Missing topic references');
      ids.add(topic.id);
      numbers.add(topic.sourceNumber);
    }
    if (data.collection.totalTopics !== data.topics.length) throw new Error('Incomplete topic collection');
    return data;
  }

  function topicCard(topic) {
    const card = element('details', undefined, 'rabbit-topic');
    card.id = topic.id;
    const summary = element('summary');
    summary.append(element('span', topic.title, 'topic-title'));
    const badge = element('span', 'Broader claim: ' + topic.status, 'topic-badge');
    badge.dataset.status = topic.status;
    summary.append(badge);
    summary.append(element('span', topic.summary, 'topic-summary'));
    summary.append(element('span', (topic.editorialAddition === true ? 'Evidence Atlas investigation' : 'Source item ' + topic.sourceNumber) + ' · ' + topic.category, 'topic-meta'));
    card.append(summary);

    const body = element('div', undefined, 'topic-details');
    body.append(element('h3', 'Evidence and limitations'), element('p', topic.assessment));
    body.append(element('h3', 'A question to investigate'), element('p', topic.question));
    body.append(element('h3', 'Sources and context'));
    const references = element('ul');
    const discovery = element('li');
    const discoveryLink = sourceLink('Discovery article · item ' + topic.sourceNumber, collection.source.url);
    discovery.append(discoveryLink);
    discovery.append(element('span', 'Topic provenance only; this article is not proof of the claim.', 'source-note'));
    if (topic.editorialAddition !== true) references.append(discovery);
    for (const source of topic.sources) {
      if (!source || typeof source.title !== 'string') continue;
      const link = sourceLink(source.title, source.url);
      if (!link) continue;
      const item = element('li');
      item.append(link);
      item.append(element('span', source.kind === 'primary' ? 'Primary source / context' : 'Research / context', 'topic-source-kind'));
      if (typeof source.note === 'string' && source.note) item.append(element('span', source.note, 'source-note'));
      references.append(item);
    }
    body.append(references);

    const connections = element('ul');
    for (const related of topic.related) {
      if (!related || typeof related.title !== 'string') continue;
      const url = relatedUrl(related.url);
      if (!url) continue;
      const item = element('li');
      const link = element('a', related.title);
      link.href = url;
      item.append(link);
      connections.append(item);
    }
    if (connections.children.length) body.append(element('h3', 'Continue in Evidence Atlas'), connections);
    const permalink = element('a', 'Link to this topic', 'topic-permalink');
    permalink.href = '#' + topic.id;
    body.append(permalink);
    card.append(body);
    return card;
  }

  function filteredTopics() {
    const terms = search.value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
    return topics.filter(topic => {
      if (category.value && topic.category !== category.value) return false;
      if (claimStatus.value && topic.status !== claimStatus.value) return false;
      const text = [topic.title, topic.summary, topic.assessment, topic.question, topic.category, topic.status, ...topic.tags].join(' ').toLocaleLowerCase();
      return terms.every(term => text.includes(term));
    });
  }

  function render() {
    if (!collection) return;
    const matches = filteredTopics();
    const openIds = new Set(Array.from(output.querySelectorAll('details[open]')).map(card => card.id));
    output.replaceChildren();
    for (const topic of matches) {
      const card = topicCard(topic);
      if (openIds.has(topic.id)) card.open = true;
      output.append(card);
    }
    status.textContent = matches.length + ' of ' + topics.length + ' topics · Open a topic to inspect evidence notes and sources.';
    if (!matches.length) output.append(element('p', 'No topics match these filters. Try a broader phrase or clear the filters.', 'catalog-empty'));
  }

  function clearFilters() {
    search.value = '';
    category.value = '';
    claimStatus.value = '';
  }

  function openHashTopic(moveFocus = true) {
    let id;
    try { id = decodeURIComponent(window.location.hash.slice(1)); } catch { return; }
    if (!topics.some(topic => topic.id === id)) return;
    let card = document.getElementById(id);
    if (!card) {
      clearFilters();
      render();
      card = document.getElementById(id);
    }
    if (!card) return;
    card.open = true;
    if (moveFocus) {
      card.querySelector('summary').focus({preventScroll: true});
      card.scrollIntoView({block: 'start'});
    }
    return true;
  }

  function fillSelect(select, values, label) {
    const first = element('option', label);
    first.value = '';
    select.replaceChildren(first);
    for (const value of [...new Set(values)].sort((a, b) => a.localeCompare(b))) {
      const option = element('option', value);
      option.value = value;
      select.append(option);
    }
  }

  function renderProvenance() {
    const provenance = document.getElementById('catalog-provenance');
    if (!provenance) return;
    provenance.replaceChildren();
    const source = collection.source;
    const article = sourceLink('Discovery article: ' + (source.publisher || 'stupidDOPE'), source.url);
    provenance.append(article);
    const details = [];
    if (source.author) details.push('by ' + source.author);
    if (source.publishedDate) details.push('published ' + source.publishedDate);
    if (source.updatedDate) details.push('updated ' + source.updatedDate);
    if (source.retrievedAt) details.push('retrieved ' + String(source.retrievedAt).slice(0, 10));
    if (details.length) provenance.append(document.createTextNode(' · ' + details.join(' · ')));
    provenance.append(document.createTextNode(' · '));
    const dataLink = element('a', 'Open the full topic data');
    dataLink.href = './rabbit-hole-topics-2026.json';
    provenance.append(dataLink);
    if (collection.reviewScope) provenance.append(element('span', 'Review scope: ' + collection.reviewScope, 'source-note'));
  }

  function renderStatusDefinitions() {
    const key = document.getElementById('catalog-status-key');
    if (!key) return;
    const defaults = {
      Unverified: 'A claim requiring further evidence; documented background does not establish the broader allegation.',
      Speculation: 'A hypothesis, interpretation or prediction not established by the evidence linked here.',
      Disputed: 'The stated claim faces relevant counterevidence described in its evidence note.'
    };
    key.replaceChildren();
    for (const name of allowedStatuses) {
      const supplied = collection.statusDefinitions?.[name];
      const description = typeof supplied === 'string' && supplied.trim() ? supplied : defaults[name];
      const group = element('div');
      group.append(element('dt', 'Broader claim: ' + name), element('dd', description));
      key.append(group);
    }
    key.hidden = false;
  }

  async function load() {
    if (loading) return;
    const retrying = !retry.hidden;
    loading = true;
    retry.setAttribute('aria-disabled', 'true');
    filters.hidden = true;
    status.textContent = 'Loading the topic collection…';
    output.setAttribute('aria-busy', 'true');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch('./rabbit-hole-topics-2026.json', {signal: controller.signal, credentials: 'omit', headers: {Accept: 'application/json'}});
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = validate(await response.json());
      collection = data.collection;
      topics = data.topics.slice().sort((a, b) => a.sourceNumber - b.sourceNumber);
      fillSelect(category, topics.map(topic => topic.category), 'All categories');
      fillSelect(claimStatus, topics.map(topic => topic.status), 'All statuses');
      clearFilters();
      const heading = document.getElementById('catalog-heading');
      const description = document.getElementById('catalog-description');
      if (heading && collection.title) heading.textContent = collection.title;
      if (description && collection.description) description.textContent = collection.description;
      renderProvenance();
      renderStatusDefinitions();
      filters.hidden = false;
      render();
      const retryFocused = document.activeElement === retry;
      const openedTopic = openHashTopic(!retrying || retryFocused);
      if (retryFocused && !openedTopic) search.focus();
      retry.hidden = true;
    } catch {
      collection = null;
      topics = [];
      output.replaceChildren();
      status.textContent = 'The topic collection could not load. Retry, open the public topic data above, or visit the discovery article.';
      retry.hidden = false;
    } finally {
      clearTimeout(timer);
      retry.removeAttribute('aria-disabled');
      output.removeAttribute('aria-busy');
      loading = false;
    }
  }

  filters.addEventListener('submit', event => { event.preventDefault(); render(); });
  search.addEventListener('input', render);
  category.addEventListener('change', render);
  claimStatus.addEventListener('change', render);
  clear.addEventListener('click', () => { clearFilters(); render(); search.focus(); });
  retry.addEventListener('click', load);
  window.addEventListener('hashchange', () => openHashTopic());
  load();
})();
