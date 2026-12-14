const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const script = new vm.Script(fs.readFileSync(path.join(__dirname, '../assets/js/council-portal.js'), 'utf8'));

function run(nodes, lists, globals) {
  const handlers = {};
  const addEventListener = (event, handler) => { handlers[event] = handler; };
  script.runInNewContext({
    document: {
      documentElement: {lang: 'zh-CN'}, addEventListener,
      querySelector: key => nodes[key] || null,
      querySelectorAll: key => lists[key] || []
    },
    window: {addEventListener}, setTimeout, clearTimeout, AbortController, setInterval() {},
    ...globals
  });
  return handlers;
}

async function forum(status, {date = '2026-12-14T12:00:00+08:00', recap = ''} = {}) {
  const days = ['22', '29'].map((day, index) => ({
    dataset: {until: '2026-12-' + day + 'T11:20:00+08:00', mask: index ? '12' : '3'},
    closedMessage: {}, querySelector() {return this.closedMessage;}
  }));
  const config = {end: days[1].dataset.until, first: '2026-12-17T00:00:00+08:00', statusUrl: '/academic-forum/api/state'};
  const nodes = {'.sc-state': {dataset: {}}, '[data-forum]': {dataset: config}, '[data-recap]': {getAttribute: () => recap}};
  for (const part of ['ask','info','first-note','pitch','after','unavailable','details']) nodes['[data-' + part + ']'] = {};
  let requests = 0;
  run(nodes, {'[data-until]': days}, {
    Date: {now: () => Date.parse(date), parse: Date.parse},
    fetch: async url => {
      requests++;
      if (url !== config.statusUrl || !status) throw Error('Unavailable');
      return Response.json(status);
    }
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(nodes['[data-ask]'].hidden, config.mode !== 'available');
  assert.equal(nodes['[data-unavailable]'].hidden, config.mode !== 'unknown');
  return {mode: config.mode, requests, closed: days.map(day => !day.closedMessage.hidden), first: !nodes['[data-first-note]'].hidden};
}

test('Forum opens for questions, follows live availability and hides elapsed dates', async () => {
  const open = {open: true, paused: false, mask: 15};
  assert.deepEqual(await forum(open, {recap:'  '}), {mode:'available', requests:1, closed:[false,false], first:true});
  assert.equal((await forum({...open, open:false, paused:true})).mode, 'paused');
  assert.deepEqual(await forum({...open, mask:12}, {date:'2026-12-22T11:20:00+08:00'}),
    {mode:'available', requests:1, closed:[true,false], first:false});
  assert.equal((await forum({...open, open:false, mask:0})).mode, 'closed');
  assert.deepEqual(await forum(open, {date:'2026-12-29T11:20:00+08:00'}),
    {mode:'closed', requests:0, closed:[true,true], first:false});
  assert.equal((await forum(open, {recap:'/published/'})).mode, 'published');
  assert.equal((await forum(null)).mode, 'unknown');
  assert.equal((await forum({...open, mask:'15'})).mode, 'unknown');
});

test('News tags work on initial navigation, clicks, Back and manual hash changes', () => {
  const tabs = ['all', 'tag-events', 'tag-administrative'].map(id => ({
    id, setAttribute(key, value) {this[key] = value;}, getAttribute(key) {return this[key];},
    addEventListener(event, handler) {this[event] = handler;}
  }));
  const articles = [tabs[1], tabs[2], tabs[2]].map(({id}) => ({dataset:{tags:id}}));
  const location = {hash: '#tag-events'};
  const history = {pushState(_state, _title, hash) {location.hash = hash;}};
  const results = {};
  const actions = run({'.sc-filters':{querySelectorAll: () => tabs}, '[data-results]':results}, {'[data-tags]':articles}, {location,history});
  const assertCount = (number, active) => {
    assert.equal(articles.filter(item => !item.hidden).length, number);
    assert.deepEqual(tabs.filter(t => t['aria-pressed'] === 'true'), [tabs[active]]);
    assert.equal(results.textContent, number + ' 篇动态');
  };
  assertCount(1, 1);
  tabs[2].click();
  assert.equal(location.hash, '#tag-administrative');
  assertCount(2, 2);
  tabs[0].click();
  assertCount(3, 0);
  location.hash = '#tag-administrative';
  actions.popstate();
  assertCount(2, 2);
  location.hash = '#old-link';
  actions.hashchange();
  assertCount(3, 0);
});
