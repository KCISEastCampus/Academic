const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const script = new vm.Script(fs.readFileSync(path.join(__dirname, '../assets/js/council-portal.js'), 'utf8'));

const forumScript = new vm.Script(fs.readFileSync(path.join(__dirname, '../assets/js/forum.js'), 'utf8'));
function run(nodes, lists, globals) {
  const handlers = {};
  const addEventListener = (event, handler) => { handlers[event] = handler; };
  (nodes['[data-forum]'] ? forumScript : script).runInNewContext({
    document: {
      documentElement: {lang: 'zh-CN'}, addEventListener,
      querySelector: key => nodes[key] || null,
      querySelectorAll: key => lists[key] || []
    },
    window: {addEventListener}, URL, setTimeout, clearTimeout, AbortController,
    ...globals
  });
  return handlers;
}

async function forum(status, {date = '2026-12-14T12:00:00+08:00', recap = '', advance = 0} = {}) {
  const days = ['22', '29'].map((day, index) => ({
    dataset: {until: '2026-12-' + day + 'T11:20:00+08:00', mask: index ? '12' : '3'},
    closedMessage: {}, querySelector() {return this.closedMessage;}
  }));
  const config = {finish:'2026-12-29T11:52:00+08:00', end: days[1].dataset.until, mask:days[1].dataset.mask, statusUrl: '/academic-forum/api/state'};
  const nodes = {'.sc-state': {dataset: {}}, '[data-forum]': {dataset: config}, '[data-recap]': {getAttribute: () => recap}};
  const firstNote = nodes['[data-first-note]'] = {dataset: {firstNote:'2026-12-29T00:00:00+08:00'}};
  for (const part of ['ask','info','unavailable','details']) nodes['[data-' + part + ']'] = {};
  let requests = 0;
  let now = Date.parse(date);
  let timer;
  run(nodes, {'[data-until]': days}, {
    Date: {now: () => now, parse: Date.parse},
    setTimeout(callback, delay) {
      if (callback.name === 'refresh') timer = {callback, delay};
    },
    fetch: async url => {
      requests++;
      if (url !== config.statusUrl || !status) throw Error('Unavailable');
      return Response.json(status);
    }
  });
  await new Promise(resolve => setImmediate(resolve));
  if (advance) {
    assert.equal(timer.delay, advance, 'the refresh wakes at the cutoff');
    assert.equal(config.mode, 'available');
    now += advance;
    await timer.callback();
  }
  assert.equal(nodes['[data-ask]'].hidden, config.mode !== 'available');
  assert.equal(nodes['[data-info]'].hidden, config.mode !== 'available');
  assert.equal(firstNote.hidden, config.mode !== 'available' || now >= Date.parse(firstNote.dataset.firstNote));
  assert.equal(nodes['[data-unavailable]'].hidden, config.mode !== 'unknown');
  return {mode: config.mode, requests, closed: days.map(day => !day.closedMessage.hidden)};
}

test('Forum opens for questions, follows live availability and hides elapsed dates', async () => {
  const open = {open: true, paused: false, mask: 15};
  assert.deepEqual(await forum(open, {recap:'  '}), {mode:'available', requests:1, closed:[false,false]});
  assert.equal((await forum({...open, open:false, paused:true})).mode, 'paused');
  assert.deepEqual(await forum({...open, mask:12}, {date:'2026-12-22T11:20:00+08:00'}),
    {mode:'available', requests:1, closed:[true,false]});
  assert.deepEqual(await forum(open, {date:'2026-12-22T11:20:00+08:00'}),
    {mode:'available', requests:1, closed:[true,false]});
  assert.equal((await forum({...open,mask:3})).mode,'closed', 'other sessions cannot reopen this event');
  assert.equal((await forum(open, {date:'2026-12-29T08:00:00+08:00'})).mode,'available');
  assert.equal((await forum(open, {date:'2026-12-28T23:59:33+08:00', advance:27000})).mode, 'available');
  assert.deepEqual(await forum(open, {date:'2026-12-29T11:19:55+08:00',advance:5000}),
    {mode:'closed', requests:1, closed:[true,true]});
  assert.equal((await forum({...open, open:false, mask:0})).mode, 'closed');
  assert.deepEqual(await forum(open, {date:'2026-12-29T11:20:00+08:00'}),
    {mode:'closed', requests:0, closed:[true,true]});
  assert.deepEqual(await forum(open, {date:'2026-12-29T11:52:00+08:00'}),
    {mode:'ended', requests:0, closed:[true,true]});
  assert.equal((await forum(open, {recap:'/published/'})).mode, 'published');
  assert.equal((await forum(null)).mode, 'unknown');
  assert.equal((await forum({...open, mask:'15'})).mode, 'unknown');
});

test('News tags work on initial navigation, clicks, Back and manual hash changes', () => {
  const tabs = ['all', 'tag-events', 'tag-administrative'].map(id => ({
    id, setAttribute(key, value) {this[key] = value;}, getAttribute(key) {return this[key];},
    addEventListener(event, handler) {this[event] = handler;}
  }));
  const articles = [tabs[1], tabs[2], tabs[2]].map(({id}) => ({
    dataset:{tags:id}, link:{href:'https://example.org/news/item/?from=news_archive'},
    querySelector() {return this.link;}
  }));
  const location = {hash: '#tag-events'};
  const history = {pushState(_state, _title, hash) {location.hash = hash;}};
  const results = {};
  const actions = run({'.sc-filters':{querySelectorAll: () => tabs}, '[data-results]':results}, {'[data-tags]':articles}, {location,history});
  const assertCount = (number, active) => {
    assert.equal(articles.filter(item => !item.hidden).length, number);
    assert.deepEqual(tabs.filter(t => t['aria-pressed'] === 'true'), [tabs[active]]);
    assert.equal(results.textContent, number + ' 篇动态');
    for (const item of articles.filter(item => !item.hidden)) {
      const url = new URL(item.link.href);
      assert.equal(url.searchParams.get('from'), 'news_archive');
      assert.equal(url.searchParams.get('filter'), active ? tabs[active].id : null);
    }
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

test('Study links share live status, deadlines and public recap handling with council cards', async () => {
  for (const [date, recap, expected, mask = 12, paused = false] of [
    ['11:19','', 'available'], ['11:19','', 'closed', 0], ['11:19','', 'paused', 12, true],
    ['11:20','', 'closed'], ['11:51','', 'closed'], ['11:52','', 'ended'], ['12:00','/published/', 'published']
  ]) {
    const feature = {dataset:{end:'2026-12-29T11:20:00+08:00',finish:'2026-12-29T11:52:00+08:00',mask:12}};
    const labels = ['available unknown','paused','closed','ended','published'].map(forumShow => ({dataset:{forumShow}}));
    let requests = 0;
    run({'[data-forum]':feature,'[data-recap]':{getAttribute:()=>recap}}, {'[data-forum-show]':labels}, {
      Date:{now:()=>Date.parse('2026-12-29T'+date+':00+08:00'),parse:Date.parse}, setTimeout(){},
      fetch: async () => { requests++; return Response.json({open: !paused && mask > 0, paused, mask}); }
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests, date < '11:20' ? 1 : 0);
    assert.equal(feature.dataset.mode,expected);
    assert.deepEqual(labels.filter(el=>!el.hidden).map(el=>el.dataset.forumShow.split(' ')[0]),[expected]);
  }
});
