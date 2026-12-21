// Checks the actual beginner walkthrough in first-investigation-guide.html.
// Run: node --test tests/investigation-guide-navigation.test.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'first-investigation-guide.html'), 'utf8');
const match = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(match, 'inline guide script exists');

function startGuide(href = 'https://guide.example/first-investigation-guide.html') {
  const focusHistory = [];
  class FakeElement {
    constructor(tag = 'div') {
      this.tag = tag;
      this.children = [];
      this.textContent = '';
      this.className = '';
      this.disabled = false;
    }
    append(...elements) { this.children.push(...elements); }
    replaceChildren(...elements) { this.children = [...elements]; }
    focus() { focusHistory.push(this); }
  }
  const ids = ['story', 'progress', 'back', 'next', 'guideStatus'];
  const elements = Object.fromEntries(ids.map(id => [id, new FakeElement()]));
  const document = {
    getElementById(id) {
      assert.ok(elements[id], 'expected existing element: ' + id);
      return elements[id];
    },
    createElement(tag) { return new FakeElement(tag); }
  };
  const location = {href}, writes = [], state = {retained:'fixture'};
  const history = {state, replaceState(nextState, unused, url) {writes.push({state:nextState,url:String(url)});location.href=String(url);}};
  const listeners = {}, window = {addEventListener(type,callback) {listeners[type]=callback;}};
  new vm.Script(match[1], {filename:'first-investigation-guide.html'}).runInNewContext({document, location, history, URL, window});
  return {elements, focusHistory, location, writes, state};
}

test('initial step shows accurate progress without stealing focus', () => {
  const {elements, focusHistory} = startGuide();
  assert.equal(elements.guideStatus.textContent, 'Step 1 of 5: Choose your mystery');
  assert.equal(elements.progress.children.length, 5);
  assert.equal(elements.progress.children.filter(x => x.className === 'on').length, 1);
  assert.equal(elements.back.disabled, true);
  assert.equal(focusHistory.length, 0);
});

test('Next/Previous move focus to the new heading and update status', () => {
  const {elements, focusHistory} = startGuide();
  elements.next.onclick();
  assert.equal(elements.guideStatus.textContent, 'Step 2 of 5: Find your clues');
  assert.equal(elements.progress.children.filter(x => x.className === 'on').length, 2);
  assert.equal(elements.story.children[1].tag, 'h2');
  assert.equal(elements.story.children[1].tabIndex, -1);
  assert.equal(focusHistory.at(-1), elements.story.children[1]);
  assert.equal(elements.back.disabled, false);
  elements.back.onclick();
  assert.equal(elements.guideStatus.textContent, 'Step 1 of 5: Choose your mystery');
  assert.equal(focusHistory.at(-1), elements.story.children[1]);
  assert.equal(elements.back.disabled, true);
});

test('last step is labeled Start again and wraps without losing heading focus', () => {
  const {elements, focusHistory} = startGuide();
  for (let i = 0; i < 4; i++) elements.next.onclick();
  assert.equal(elements.guideStatus.textContent, 'Step 5 of 5: Build your case file');
  assert.equal(elements.progress.children.filter(x => x.className === 'on').length, 5);
  assert.equal(elements.next.textContent, 'Start again ↺');
  elements.next.onclick();
  assert.equal(elements.guideStatus.textContent, 'Step 1 of 5: Choose your mystery');
  assert.equal(elements.next.textContent, 'Next step →');
  assert.equal(focusHistory.length, 5);
  assert.equal(focusHistory.at(-1), elements.story.children[1]);
});

test('the source-inspection path labels citation metadata instead of equating it with proof', () => {
  assert.match(html, /href="\.\/evidence-board\.html">Inspect the Evidence Board/);
  assert.match(html, /Evidence Board cards are citation metadata, not proof/);
  assert.match(html, /read the original documents before relying on them/);
  assert.match(html, /id="guideStatus" role="status" aria-live="polite" aria-atomic="true"/);
  assert.match(html, /id="progress" aria-hidden="true"/);
  assert.match(html, /<div id="story"[^>]*><\/div>/);
  assert.match(html, /\.paper h2:focus\{outline:/);
});

test('step links restore every valid step without stealing focus; invalid values start at one', () => {
  for (const value of ['1','2','3','4','5','0','6','2.5','03','3x','']) {
    const {elements,focusHistory,writes} = startGuide('https://guide.example/first-investigation-guide.html?step='+value);
    const expected = ['1','2','3','4','5'].includes(value) ? Number(value) : 1;
    assert.match(elements.guideStatus.textContent,new RegExp('^Step '+expected+' of 5:'));
    assert.equal(elements.back.disabled,expected===1);
    assert.equal(elements.next.textContent,expected===5?'Start again ↺':'Next step →');
    assert.equal(focusHistory.length,0);assert.equal(writes.length,0,'opening a link does not rewrite history');
  }
});

test('Next, Previous and restart retain the step in the URL while preserving other URL and history state', () => {
  const {elements,location,writes,state} = startGuide('https://guide.example/first-investigation-guide.html?keep=fixture&step=3#story');
  for (const [action,expected] of [['next',4],['back',3],['next',4],['next',5],['next',1]]) {
    elements[action].onclick();
    const url = new URL(location.href);
    assert.equal(url.searchParams.get('step'),String(expected));assert.equal(url.searchParams.get('keep'),'fixture');assert.equal(url.hash,'#story');
    assert.equal(writes.at(-1).state,state,'existing history state retained');
    const reloaded = startGuide(location.href);
    assert.match(reloaded.elements.guideStatus.textContent,new RegExp('^Step '+expected+' of 5:'));
  }
});
