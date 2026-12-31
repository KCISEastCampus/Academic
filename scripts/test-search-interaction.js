const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../assets/js/search.js'), 'utf8')
  .replace("return import(/* webpackIgnore: true */ '/pagefind/pagefind.js')", 'return Promise.resolve(window.pagefind)');

function setup({ fallback = false, lang = 'en', state = null, current = '/', units = {}, directory = false, practice = null } = {}) {
  const document = new EventTarget();
  function element(tag = 'div') {
    const node = new EventTarget();
    const attrs = {};
    node.tagName = tag;
    node.style = {};
    node.children = [];
    node.classList = { add() {} };
    node.setAttribute = (key, value) => { attrs[key] = value; };
    node.getAttribute = key => attrs[key] ?? null;
    node.appendChild = child => node.children.push(child);
    node.append = (...children) => node.children.push(...children);
    node.querySelectorAll = () => node.children.flatMap(child => child.tagName === 'a' ? [child] : child.querySelectorAll?.() || []);
    node.focus = () => { document.activeElement = node; };
    node.getClientRects = () => node.hidden ? [] : [{}];
    node.getBoundingClientRect = () => ({ top: 0, bottom: 100 });
    node.hasAttribute = key => Object.hasOwn(attrs, key);
    node.closest = selector => selector === 'a.list-group-item' && node.tagName === 'a' ? node : node.inert ? node : null;
    node.select = () => {};
    Object.defineProperty(node, 'innerHTML', { set: () => { node.children = []; } });
    return node;
  }
  const input = element('input'), results = element(), status = element(), dialog = element(), trigger = element('button'), close = element('button');
  if (practice) {
    input.setAttribute('data-practice-source', '/assets/practice-search.json');
    input.setAttribute('data-paperpick-url', 'https://paperpick.app/');
  }
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
  document.getElementById = id => ({
    'search-input': input, 'search-results': results, 'search-status': status,
    siteSearchDialog: dialog, 'search-close': close,
    'study-units': { textContent: JSON.stringify(units) }
  })[id];
  const field = directory ? element('button') : null;
  document.querySelectorAll = () => field ? [trigger, field] : [trigger];
  document.querySelector = selector => selector === '.search-launch[data-open-search]' ? field : trigger;
  document.createElement = element;
  document.documentElement = { lang };
  let timer, failFetch = false, fetches = 0;
  const pending = new Map();
  const location = new URL(current, 'https://academic.example/');
  const entries = [{ state, href: location.href }];
  let index = 0;
  function travel(delta) {
    index += delta;
    location.href = entries[index].href;
    window.dispatchEvent(new Event('popstate'));
  }
  const history = {
    get state() { return entries[index].state; },
    set state(next) { entries[index].state = next; },
    pushState(next, _, href) {
      location.href = href;
      entries.splice(++index, Infinity, { state: next, href: location.href });
    },
    replaceState(next) { this.state = next; },
    back() { travel(-1); }, forward() { travel(1); },
  };
  const window = Object.assign(new EventTarget(), {
    siteLanguage: {
      text: key => ({ search_count: '%count% results', search_limit: 'First %count% results', no_matches: 'No matches', search_loading: 'Searching', search_error: 'Unavailable' })[key],
      apply() {}
    },
    pagefind: fallback ? null : { search: query => new Promise(resolve => pending.set(query, resolve)) }
  });
  // Simulate the directory's responsive search shortcut without a layout engine.
  let showField;
  if (field) {
    trigger.classList.toggle = (name, value) => {
      assert.equal(name, 'search-in-view');
      trigger.hidden = value;
    };
    window.IntersectionObserver = class {
      constructor(callback) { showField = ratio => callback([{ intersectionRatio: ratio }]); }
      observe(target) { assert.equal(target, field); }
    };
  }
  vm.runInNewContext(source, {
    IntersectionObserver: window.IntersectionObserver,
    document, window, history, performance: { getEntriesByType: () => [{ type: 'back_forward' }] },
    URL, location, console: { error() {} }, setTimeout: fn => { timer = fn; }, clearTimeout() {},
    fetch: async url => {
      if (url === '/assets/practice-search.json') return { ok: true, json: async () => practice };
      fetches++;
      return { ok: !failFetch, json: async () => [
        { title: '直流电路', lang: 'zh-CN', unit: 'PH02', url: '/zh/circuits/', content: '' },
        { title: '电路分析', lang: 'zh-CN', unit: 'PH03', url: '/zh/fields/', content: '' },
        { title: 'Energy EN', lang: 'en', url: '/energy/', content: '' },
        { title: 'Energy 中文', lang: 'zh-CN', url: '/zh/energy/', content: '' },
        { title: '热学', lang: 'zh-CN', url: '/zh/heat/', topics: { change: { title: '物态变化', terms: [['比热容', 'specific heat capacity']] } } }
      ] };
    }
  });
  function key(node, value, modifiers = {}) {
    const event = new Event('keydown', { cancelable: true });
    Object.assign(event, { key: value, ...modifiers });
    node.dispatchEvent(event);
    return event;
  }
  async function runTimer() {
    const done = timer();
    await Promise.resolve();
    await Promise.resolve();
    return { done };
  }
  function start(query) {
    input.value = query;
    input.dispatchEvent(new Event('input'));
    return runTimer();
  }
  function finish(query, titles, urls = []) {
    pending.get(query)({ results: titles.map((title, index) => ({ data: async () => ({ meta: { title }, url: urls[index] ?? '/' + title + '/', excerpt: '' }) })) });
  }
  return { document, window, history, input, results, status, dialog, trigger, field, showField, close, key, start, finish, runTimer, setFailure: value => { failFetch = value; }, fetches: () => fetches };
}

(async () => {
  for (const count of [10, 11]) {
    const limited = setup();
    const search = await limited.start('algebra');
    limited.finish('algebra', Array.from({ length: count }, (_, i) => 'lesson-' + i));
    await search.done;
    assert.equal(limited.results.children.length, 10);
    assert.equal(limited.status.textContent, count === 10 ? '10 results' : 'First 10 results');
  }
  const s = setup();
  s.trigger.dispatchEvent(new Event('click'));
  assert(s.dialog.open);
  assert.equal(s.document.activeElement, s.input);
  const first = await s.start('first');
  s.finish('first', ['one', 'two']);
  await first.done;
  assert.equal(s.status.textContent, '2 results');
  let opens = 0;
  s.results.children[0].click = () => { opens++; };
  for (const modifiers of [{ isComposing: true }, { keyCode: 229 }, {}]) {
    if (!Object.keys(modifiers).length) s.document.dispatchEvent(new Event('compositionstart'));
    for (const key of ['Enter', 'ArrowDown', 'ArrowUp', 'Escape']) {
      assert(!s.key(s.input, key, modifiers).defaultPrevented, key + ' belongs to the IME');
      assert(s.dialog.open);
      assert.equal(s.document.activeElement, s.input);
    }
    assert(!s.key(s.document, 'k', { ctrlKey: true, ...modifiers }).defaultPrevented);
  }
  const cancel = new Event('cancel', { cancelable: true });
  s.dialog.dispatchEvent(cancel);
  assert(cancel.defaultPrevented);
  s.document.dispatchEvent(new Event('compositionend'));
  assert.equal(opens, 0, 'Confirming text in an input method does not navigate');
  assert(s.key(s.input, 'Enter').defaultPrevented);
  assert.equal(opens, 1, 'Enter opens the first visible result');
  s.key(s.input, 'ArrowDown');
  assert.equal(s.document.activeElement, s.results.children[0], 'ArrowDown moves real focus onto a result link');
  s.key(s.results, 'ArrowDown');
  assert.equal(s.document.activeElement, s.results.children[1]);
  s.key(s.results, 'ArrowDown');
  assert.equal(s.document.activeElement, s.input, 'End of results returns to the query');
  s.key(s.input, 'ArrowUp');
  assert.equal(s.document.activeElement, s.results.children[1]);

  s.history.state = { unrelated: true };
  s.results.scrollTop = 16;
  const selected = s.results.children[1];
  const activateResult = modifiers => {
    const click = Object.assign(new Event('click'), { button: 0, ...modifiers });
    Object.defineProperty(click, 'target', { value: selected });
    s.results.dispatchEvent(click);
  };
  activateResult({ ctrlKey: true });
  assert.equal(s.history.state.academicSearch, undefined, 'Opening another tab leaves the history entry alone');
  activateResult();
  assert.equal(s.history.state.unrelated, true);
  const restored = setup({ state: s.history.state });
  restored.window.dispatchEvent(new Event('pageshow'));
  assert(restored.dialog.open);
  assert.equal(restored.input.value, 'first');
  const restore = await restored.runTimer();
  restored.finish('first', ['one', 'two']);
  await restore.done;
  assert.equal(restored.document.activeElement, restored.results.children[1]);
  assert.equal(restored.results.scrollTop, 16);
  restored.close.dispatchEvent(new Event('click'));
  assert.equal(restored.history.state.academicSearch, undefined, 'Dismissing the restored search clears its saved state');
  assert.equal(restored.history.state.unrelated, true);

  const mixed = await s.start('routes');
  s.finish('routes', ['Lesson', 'Elsewhere', 'Missing', 'Broken'], ['/algebra/?unit=1#intro', 'https://other.example/lesson', '', 'http://[']);
  await mixed.done;
  assert.deepEqual(s.results.children.map(link => link.href), ['https://academic.example/algebra/?unit=1#intro']);
  assert.equal(s.status.textContent, '1 results');
  const empty = await s.start('outside');
  s.finish('outside', ['Elsewhere'], ['https://other.example/']);
  await empty.done;
  assert.equal(s.results.children[0].getAttribute('data-ui'), 'no_matches');
  assert.equal(s.status.textContent, 'No matches');

  const old = await s.start('old');
  const recent = await s.start('recent');
  s.finish('recent', ['new']);
  await recent.done;
  s.finish('old', ['stale']);
  await old.done;
  assert.equal(s.results.children[0].children[0].textContent, 'new', 'A slower old query cannot replace the current results');
  const late = await s.start('late');
  s.close.dispatchEvent(new Event('click'));
  s.finish('late', ['too-late']);
  await late.done;
  assert.equal(s.results.style.display, 'none');
  assert.equal(s.status.textContent, '');
  assert.equal(s.document.activeElement, s.trigger, 'Closing restores focus to the opener');
  s.key(s.document, 'K', { ctrlKey: true });
  assert(s.dialog.open, 'Shortcut works with uppercase K too');
  s.input.value = 'x';
  s.input.dispatchEvent(new Event('input'));
  assert.equal(s.results.style.display, 'none', 'A short query hides prior results');
  assert(s.key(s.input, 'Escape').defaultPrevented, 'Escape bypasses the search input clear action');
  assert.equal(s.dialog.open, false, 'One Escape closes search even with a nonempty query');
  assert.equal(s.document.activeElement, s.trigger);

  for (const hidden of [true, false]) {
    const drawerLink = { getClientRects: () => hidden ? [] : [{}], closest: () => hidden ? null : { inert: true }, focus() { throw Error('Must not focus an inaccessible drawer link'); } };
    s.document.activeElement = drawerLink;
    s.key(s.document, 'k', { ctrlKey: true });
    s.dialog.close();
    assert.equal(s.document.activeElement, s.trigger, 'Closing search returns to its visible launcher when the old drawer target is hidden or inert');
  }

  const home = setup({ directory: true });
  home.showField(1);
  assert(home.trigger.hidden, 'One search launcher while the directory field is visible');
  home.field.dispatchEvent(new Event('click'));
  home.dialog.close();
  assert.equal(home.document.activeElement, home.field);
  home.showField(0);
  assert(!home.trigger.hidden, 'The toolbar provides search below the directory field');
  home.trigger.dispatchEvent(new Event('click'));
  home.showField(1);
  home.dialog.close();
  assert.equal(home.document.activeElement, home.field, 'A hidden icon cannot take focus from the visible launcher');

  // Bilingual definitions outrank incidental matches, with one destination per lesson.
  for (const lang of ['en', 'zh-CN']) {
    const b = setup({ lang });
    let merges = 0;
    const engine = {
      async init() {},
      async mergeIndex(path, options) {
        assert.equal(path, 'https://academic.example/pagefind/');
        assert.equal(options.language, lang === 'en' ? 'zh-cn' : 'en');
        merges++;
      },
      async search() {
        const topics = JSON.stringify({ heat: { title: 'Change of state', terms: [['比热容', 'specific heat capacity'], ['比潜热', 'specific latent heat']] } });
        return { results: [
          { url: '/admissions/', meta: { title: 'Admission notes' } },
          { url: '/zh/lesson/', meta: { title: '热学', language: 'zh-CN', topics, section: 'A2 物理', unit: 'PH04' } },
          { url: '/lesson/', meta: { title: 'Thermal Physics', language: 'en', topics, section: 'A2 Physics', unit: 'PH04' } },
          { url: '/review/', meta: { title: 'Review', language: 'en' }, sub_results: [
            { anchor: { id: 'heat-review' }, title: 'Specific heat capacity' }
          ] }
        ].map(entry => ({ data: async () => entry })) };
      }
    };
    b.window.pagefind = { createInstance: () => engine };
    for (const q of ['比热容', 'specific heat capacity']) {
      await (await b.start(q)).done;
      assert.equal(b.results.children.length, 3);
      const first = b.results.children[0];
      assert.equal(first.href, 'https://academic.example' + (lang === 'en' ? '/lesson/' : '/zh/lesson/') + '#heat');
      assert.match(first.children[1].textContent, /PH04 · Change of state/);
      assert.equal(first.children[2].textContent, '比热容 · specific heat capacity');
    }
    assert.equal(b.results.children[1].href, 'https://academic.example/review/#heat-review');
    if (lang === 'zh-CN') assert.equal(b.results.children[1].children[0].children[0].textContent, 'English');
    assert.equal(merges, 1);
    assert.equal(b.fetches(), 0);
  }

  const scoped = setup({ lang: 'zh-CN' });
  scoped.window.pagefind = { async search() {
    return {results:[{data:async () => ({
      url:'/zh/alevel/a2-physics/quick-reference/', meta:{
        title:'速查', language:'zh-CN', section:'A2 物理', unit:'PH03', description:'先阅读圆周运动。'
      },
      sub_results:[
        {anchor:{id:'orbit'},title:'圆周运动',plain_excerpt:'线速度。'},
        {anchor:{id:'charge'},title:'电容器放电',plain_excerpt:'经过一个时间常数，电容器电压降到初值的 37%。'}
      ]
    })}]};
  }};
  await (await scoped.start('电容 37%')).done;
  const hit = scoped.results.children[0];
  assert(hit.href.endsWith('/quick-reference/#charge'));
  assert.match(hit.children[2].textContent,/37%/);
  assert(!hit.children.some(node => node.textContent?.includes('圆周运动')));
  const phrase = setup({lang:'en'});
  phrase.window.pagefind = {async search() {
    return {results: [
      {url:'/speed/',meta:{title:'Motion'},sub_results:[
        {anchor:{id:'speed'},title:'Travel',plain_excerpt:'A train moves at a constant speed.'}
      ]},
      {url:'/radioactivity/',meta:{title:'Decay'},sub_results:[
          {anchor:{id:'radioactive'},title:'Random decay',plain_excerpt:'A constant probability per unit time.'}
        ]},
        {url:'/capacitor/',meta:{title:'RC', topics:JSON.stringify({
          tau:{title:'Time constant',terms:[['time constant']]}
        })},sub_results:[
        {anchor:{id:'tau'},title:'Time constant',plain_excerpt:'Use the time constant to compare curves.'}
      ]}
    ].map(hit => ({data:async () => hit}))};
  }};
  await (await phrase.start('time constant')).done;
  assert.equal(phrase.results.children.length,1);
  assert(phrase.results.children[0].href.endsWith('/capacitor/#tau'));
  const catalog = setup({lang:'en'});
  let fragmentLoads = 0;
  catalog.window.pagefind = { async search() {
    // Simulate Pagefind assigning the first 30 slots to the other language.
    const results = Array.from({length:30}, (_, i) => ({
      id:'zh-cn_' + i, data: async () => ({url:'/zh/methods-' + i + '/', meta:{title:'Statistics',section:'Statistics',language:'zh-CN'},
        sub_results:[{anchor:{id:'practice'},title:'Study methods for statistics',plain_excerpt:'Study methods for statistics.'}]})
    }));
    results.push({id:'en_30', data:async () => ({url:'/study-methods/',meta:{title:'Study methods',language:'en'},
      sub_results:[{anchor:{id:'ch3'},title:'Study methods',plain_excerpt:'More study methods.'}]})});
    return { results:results.map(hit => ({id:hit.id, data:() => { fragmentLoads++; return hit.data(); }})) };
  }};
  await (await catalog.start('Study methods')).done;
  assert.equal(fragmentLoads,20,'bilingual selection must not increase the fragment budget');
  assert.equal(catalog.results.children[0].href,'https://academic.example/study-methods/');
  assert.equal(catalog.results.children[1].children.length,2,'do not repeat the section including its full stop');
  const acronyms = setup({lang:'en'});
  acronyms.window.pagefind = {async search() {
    return {results:[
      {url:'/statistics/',meta:{title:'Mean tests',section:'Statistics'},excerpt:'Read the <mark>T</mark> table.'},
      {url:'/admissions/tmua-esat/',meta:{title:'ESAT & TMUA',language:'zh-CN'}},
      {url:'/revision/',meta:{title:'Revision'},excerpt:'Practice for <mark>TMUA</mark>.'}
    ].map(hit => ({data:async () => hit}))};
  }};
  await (await acronyms.start('TMUA')).done;
  assert.deepEqual(acronyms.results.children.map(row => row.href), [
    'https://academic.example/admissions/tmua-esat/', 'https://academic.example/revision/'
  ]);
  const original = setup({lang:'en'});
  original.window.pagefind = {async search() {
    return {results:[{data:async () => ({url:'/study-methods/',meta:{title:'Study methods', language:'en'}})}]};
  }};
  await (await original.start('Study methods')).done;
  assert.equal(original.results.children[0].children[0].children[0].textContent,'Chinese original');

  const units = { PH02: { title: 'AS 物理', url: '/zh/physics/#unit-2', lang: 'zh-CN' } };
  const unitSearch = setup({ lang: 'zh-CN', units });
  const calls = [];
  const meta = { section: 'AS 物理', unit: 'PH02', language: 'zh-CN' };
  unitSearch.window.pagefind = {
    async search(query, options) {
      calls.push([query, options.filters.unit]);
      return { results: [
        { url: '/zh/fields/', meta: { ...meta, unit: 'PH03', title: '电路分析' } },
        { url: '/zh/review/', meta: { ...meta, title: '单元复习', position: '10' },
          sub_results: [{ anchor: { id: 'sources-and-next' }, title: '来源', plain_excerpt: '电路' }] },
        { url: '/zh/circuits/', meta: { ...meta, title: '直流电路', position: '2' } }
      ].map(entry => ({ data: async () => entry })) };
    }
  };
  const paths = s => s.results.children.map(link => link.href.replace('https://academic.example', ''));
  await (await unitSearch.start('ph02')).done;
  assert.deepEqual(paths(unitSearch), ['/zh/physics/#unit-2', '/zh/circuits/', '/zh/review/']);
  await (await unitSearch.start('PH02 电路')).done;
  assert.deepEqual(paths(unitSearch), ['/zh/circuits/', '/zh/review/']);
  await (await unitSearch.start('PH02 来源')).done;
  assert.equal(paths(unitSearch)[0], '/zh/review/#sources-and-next');
  assert.deepEqual(calls, [[null, 'PH02'], ['电路', 'PH02'], ['来源', 'PH02']]);


  const practice = {
    units: { PH02: ['physics', 'U2'], EC01: ['economics', 'U1'] },
    subjects: { physics: { zh: '物理' }, economics: { zh: '经济学' } },
    topics: [{ code: 'PH02', id: 'circuits', en: 'Circuits', zh: '直流电路', aliases: ['DC Circuits'],
      lessons: { zh: '/zh/circuits/' }, chapters: 'U2:3.4.4,U2:3.4.5' }]
  };
  const paired = setup({ lang: 'zh-CN', units, practice, fallback: true });
  for (const term of ['ph02', 'ＰＨ０２', 'PH 02', 'PH-02']) {
    await (await paired.start(term)).done;
    const links = paired.results.querySelectorAll('a.list-group-item');
    assert.equal(links.length, 3);
    assert.equal(links[0].href, 'https://academic.example/zh/physics/#unit-2');
    assert.equal(links[1].href, 'https://paperpick.app/physics/?unit=U2&view=questions&units=U2&lesson_lang=zh&utm_source=academic&utm_medium=referral&utm_content=search');
    assert.equal(links[1].target, '_blank');
    assert.equal(links[1].rel, 'noopener noreferrer');
    assert.equal(links[2].href, 'https://academic.example/zh/circuits/');
    assert.equal(paired.status.textContent, '3 results');
    paired.key(paired.input, 'ArrowDown');
    assert.equal(paired.document.activeElement, links[0]);
    paired.key(paired.results, 'ArrowDown');
    assert.equal(paired.document.activeElement, links[1]);
  }
  for (const term of ['PH02 直流电路', 'DC Circuits', 'circuits']) {
    await (await paired.start(term)).done;
    const links = paired.results.querySelectorAll('a.list-group-item');
    assert.equal(links.length, 2);
    assert.equal(links[0].href, 'https://academic.example/zh/circuits/');
    assert.equal(links[1].href, 'https://paperpick.app/physics/?unit=U2&view=questions&units=U2&chapters=U2%3A3.4.4%2CU2%3A3.4.5&lesson_lang=zh&lesson_topic=circuits&utm_source=academic&utm_medium=referral&utm_content=search');
  }
  await (await paired.start('EC01')).done;
  const only = paired.results.querySelectorAll('a.list-group-item');
  assert.equal(only.length, 1);
  assert.match(only[0].href, /^https:\/\/paperpick\.app\/economics\//);
  for (const term of ['AC01','PH02 unrelated','未知词','PH02&tag=unknown','PH02 直流']) {
    await (await paired.start(term)).done;
    assert(!paired.results.querySelectorAll('a.list-group-item').some(a => a.target === '_blank'));
  }
  const damaged = setup({ lang: 'zh-CN', units, practice: { ...practice, topics: [null] }, fallback: true });
  await (await damaged.start('直流电路')).done;
  assert.deepEqual(paths(damaged), ['/zh/circuits/']);

  const offline = setup({ lang: 'zh-CN', units, fallback: true });
  await (await offline.start('PH02')).done;
  assert.deepEqual(paths(offline), ['/zh/physics/#unit-2', '/zh/circuits/']);
  await (await offline.start('电路PH02')).done;
  assert.deepEqual(paths(offline), ['/zh/circuits/']);

  const questions = setup({ lang: 'zh-CN', units, fallback: true });
  questions.window.siteLanguage.questions = [{
    code: 'PH03', lessons: { zh: '/zh/capacitors/' }, learn: 'time-constant',
    'zh-CN': { question: '还剩多少？', section: '时间常数' },
    rules: [[['电容', 'RC'], ['37%', '0.368']]]
  }];
  for (const query of ['PH02 电容 37%', 'PH99 RC 37%', '电容137%', 'arc 37%', '电容0.3685']) {
    await (await questions.start(query)).done;
    assert.equal(questions.status.textContent, 'No matches', query);
  }
  const unavailable = setup({ lang: 'zh-CN', fallback: true });
  unavailable.window.siteLanguage.questions = questions.window.siteLanguage.questions;
  unavailable.setFailure(true);
  await (await unavailable.start('电容放电 ３７ ％')).done;
  assert.deepEqual(paths(unavailable), ['/zh/capacitors/#time-constant']);

  const local = setup({ current: '/lesson/#heat', state: { other: 'preserved' } });
  const heading = { tabIndex: -1, hasAttribute: () => false,
    setAttribute(key, value) { this[key] = value; },
    focus() { local.document.activeElement = this; },
    scrollIntoView(options) { this.position = options.block; }
  };
  const getElement = local.document.getElementById;
  local.document.getElementById = id => id === 'heat' ? heading : getElement(id);
  local.trigger.dispatchEvent(new Event('click'));
  const repeated = await local.start('heat');
  local.finish('heat', ['Lesson'], ['/lesson/#heat']);
  await repeated.done;
  local.results.scrollTop = 37;
  const select = Object.assign(new Event('click', { cancelable: true }), { button: 0 });
  Object.defineProperty(select, 'target', { value: local.results.children[0] });
  local.results.dispatchEvent(select);
  assert(select.defaultPrevented && !local.dialog.open, 'Selecting the current fragment closes search too');
  assert.equal(local.document.activeElement, heading);
  assert.equal(heading.position, 'start');
  assert.equal(heading.tabindex, '-1');
  assert.equal(local.history.state.other, 'preserved');
  assert.equal(local.history.state.academicSearch, undefined);
  local.history.back();
  assert(local.dialog.open);
  assert.equal(local.input.value, 'heat');
  const resultRestore = await local.runTimer();
  local.finish('heat', ['Lesson'], ['/lesson/#heat']);
  await resultRestore.done;
  assert.equal(local.document.activeElement, local.results.children[0]);
  assert.equal(local.results.scrollTop, 37);
  heading.position = null;
  local.history.forward();
  assert(!local.dialog.open);
  assert.equal(local.document.activeElement, heading);
  assert.equal(heading.position, 'start');
  assert.equal(local.history.state.other, 'preserved');
  // Forward before the result fetch resolves must not refocus a hidden result.
  local.history.back();
  const interrupted = await local.runTimer();
  local.history.forward();
  local.finish('heat', ['Lesson'], ['/lesson/#heat']);
  await interrupted.done;
  assert.equal(local.document.activeElement, heading);
  assert.equal(local.results.style.display, 'none');
  local.trigger.dispatchEvent(new Event('click'));
  local.history.state = { unrelated: true };
  local.window.dispatchEvent(new Event('popstate'));
  assert(local.dialog.open, 'Unrelated history entries do not dismiss search');

  for (const lang of ['en', 'zh-CN']) {
    const f = setup({ fallback: true, lang });
    f.setFailure(true);
    await (await f.start('energy')).done;
    assert.equal(f.status.textContent, 'Unavailable', 'Network failure is distinct from zero matches');
    f.setFailure(false);
    await (await f.start('energy')).done;
    assert.equal(f.fetches(), 2, 'A failed fallback download can be retried');
    assert.equal(f.results.children.length, 1, 'Fallback respects the document search language');
    assert.equal(f.results.children[0].href, 'https://academic.example' + (lang === 'en' ? '/energy/' : '/zh/energy/'));
    await (await f.start('specific heat capacity')).done;
    assert.equal(f.results.children[0].href, 'https://academic.example/zh/heat/#change');
  }
  console.log('Search interaction passed: dialog focus, keyboard links, stale queries, close cancellation, fallback language and retry.');
})().catch(error => { console.error(error); process.exitCode = 1; });
