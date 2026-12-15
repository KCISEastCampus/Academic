// Read public links from a Jekyll build independently of the plugin's route data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const site = path.join(__dirname, '../_site');
const read = url => fs.readFileSync(path.join(site, url, 'index.html'), 'utf8');
const attr = (tag, name) => tag.match(new RegExp(' ' + name + '="([^"]*)"'))?.[1];
const links = html => [...html.matchAll(/<a\b[^>]*>/g)].map(([tag]) => tag);
const indexed = JSON.parse(fs.readFileSync(path.join(site, 'assets/search.json'), 'utf8'));
const courses = [
  'alevel/as-biology', 'alevel/as-chemistry', 'alevel/as-economics', 'alevel/as-physics',
  'alevel/as-mathematics', 'alevel/as-further-mathematics',
  'alevel/a2-biology', 'alevel/a2-chemistry', 'alevel/a2-physics',
  'alevel/a2-mathematics-overview', 'alevel/a2-mathematics',
  'alevel/a2-mathematics/mechanics', 'alevel/a2-mathematics/statistics',
  'alevel/a2-further-mathematics-overview', 'alevel/a2-further-mathematics',
  'alevel/a2-further-mathematics/statistics',
  'igcse/biology', 'igcse/chemistry', 'igcse/mathematics', 'igcse/physics'
];

function navigation(url, name) {
  const html = read(url);
  const nav = html.match(new RegExp('<nav class="' + name + '"[^>]*>([\\s\\S]*?)</nav>'));
  assert(nav, url + ' missing ' + name);
  assert(html.includes('/assets/css/course-navigation.css?v='), url + ' missing course styles');
  return nav[1];
}

function checkShortcut(tag, course) {
  const url = new URL(attr(tag, 'href'), 'https://example.test' + course);
  assert.equal(url.origin, 'https://example.test');
  const { pathname, hash } = url;
  if (pathname.endsWith('.pdf')) {
    assert(fs.existsSync(path.join(site, pathname)), pathname);
  } else {
    const target = read(pathname);
    if (hash) assert(target.includes('id="' + decodeURIComponent(hash.slice(1)) + '"'), course + ' → ' + hash);
    if (/^\/zh\/igcse\/(biology|chemistry)\/$/.test(course)) {
      assert.equal(attr(tag, 'hreflang'), 'en');
      assert.equal(pathname, course.slice(3));
    } else {
      assert.equal(pathname.startsWith('/zh/'), course.startsWith('/zh/'), url.href);
    }
  }
  return pathname;
}

function checkCourse(course) {
  const buttons = links(navigation(course, 'course-actions'));
  assert.equal(buttons.length, 3, course);
  const [start] = buttons.map(tag => checkShortcut(tag, course));
  const groups = new Map();
  const html = read(course);
  for (const [, attrs, list] of html.matchAll(/<ol class="course-lessons"([^>]*)>([\s\S]*?)<\/ol>/g)) {
    const unit = attr(attrs, 'data-unit') || '';
    if (!groups.has(unit)) groups.set(unit, []);
    const lessons = groups.get(unit);
    assert.equal(Number(attr(attrs, 'start') || 1), lessons.length + 1, course + unit);
    const rows = links(list);
    assert.equal(rows.length, list.match(/<li>/g).length, course + ' one link per lesson');
    for (const tag of rows) {
      const url = new URL(attr(tag, 'href'), 'https://example.test' + course).pathname;
      const anchor = attr(tag, 'id');
      assert.equal(anchor, 'lesson-' + url.split('/').at(-2), url);
      assert.equal(html.split('id="' + anchor + '"').length, 2, url + ' unique return anchor');
      lessons.push(url);
      if (groups.size === 1 && lessons.length === 1) assert.equal(start, url, course);
    }
  }
  const directory = /(?:-overview|as-economics|as-biology|igcse\/(biology|chemistry))\/$/.test(course);
  assert.equal(groups.size === 0, directory, course + ' lesson lists');
  for (const [unit, lessons] of groups) {
    lessons.forEach((url, i) => {
      const nav = navigation(url, 'lesson-nav');
      const [home, ...steps] = links(nav);
      assert.equal(attr(home, 'href'), course + '#lesson-' + url.split('/').at(-2), url);
      const position = (unit ? unit + ' · ' : '') + (i + 1) + ' / ' + lessons.length;
      assert(nav.replace(/<[^>]*>/g, '').includes(position), url + ' ' + position);
      const expected = [['prev', lessons[i - 1]], ['next', lessons[i + 1]]].filter(([, href]) => href);
      assert.deepEqual(steps.map(tag => [attr(tag, 'rel'), attr(tag, 'href')]), expected, url);
      assert.equal(indexed.find(item => item.url === url)?.position, i + 1, url + ' search order');
      assert(read(url).includes('data-pagefind-meta="position[content]" content="' + (i + 1) + '"'), url);
      const content = read(url).match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
      const next = lessons[i + 1];
      const onward = next || attr(home, 'href');
      const hasStart = next && content.includes('href="' + next + '#start"');
      if (hasStart) assert(read(next).includes('id="start"'), url + ' links to an existing first activity');
      assert(content.includes('href="' + onward + '"') || hasStart, url + ' has an onward or return link');
      const manual = content.split('<nav class="lesson-continue"')[0];
      if (manual.includes('href="' + onward + '"') || hasStart) {
        assert(!content.includes('<nav class="lesson-continue"'), url + ' must not duplicate a written transition');
      }
      if (!next) assert.doesNotMatch(content, /<a\b[^>]*>\s*(?:下一课|Next(?: lesson)?(?:\s*[:：]|<\/a>))/i, url);
    });
  }
  return Array.from(groups, ([unit, urls]) => [unit, urls.map(url => url.slice(course.length))]);
}

for (const slug of courses) {
  const route = checkCourse('/' + slug + '/');
  if (/as-(biology|economics)$/.test(slug)) continue;
  assert.deepEqual(checkCourse('/zh/' + slug + '/'), route, slug + ' bilingual sequence');
}

assert.match(read('/zh/alevel/as-chemistry/amount-and-equations/'), /href="\/zh\/alevel\/as-chemistry\/">AS 化学<\/a>/);

for (const prefix of ['', '/zh']) {
  for (const slug of ['alevel/a2-physics/quick-reference', 'alevel/a2-mathematics/mechanics/momentum-bridge',
    'alevel/a2-biology/prerequisites', 'igcse/mathematics/mixed-review']) {
    const url = prefix + '/' + slug + '/';
    const course = url.replace(/[^/]+\/$/, '');
    const nav = navigation(url, 'lesson-nav');
    assert.doesNotMatch(nav, /lesson-position|rel="(?:prev|next)"/, url);
    assert.deepEqual(links(nav).map(tag => attr(tag, 'href')),
      [course, attr(links(navigation(course, 'course-actions'))[0], 'href')], url);
  }
}
// The public, localized directory powers both unit queries and timetable links.
const codes = 'MA01 MA02 MA03 MA04 MA05 FM01 FM02 FM03 FM04 PH01 PH02 PH03 PH04 CH01 CH02 CH03 BL02 BL03 BL04 BL05'.split(' ');
for (const prefix of ['', '/zh']) {
  const nerves = read(prefix + '/alevel/a2-biology/nervous-communication/');
  const muscles = prefix + '/alevel/a2-biology/muscles/';
  assert(nerves.includes('href="' + muscles + '#mechanism"'));
  assert(navigation(prefix + '/alevel/a2-biology/nervous-communication/', 'lesson-continue').includes('href="' + muscles + '"'));
  const directory = url => JSON.parse(read(url).match(/<script id="study-units"[^>]*>(.*?)<\/script>/)[1]);
  const units = directory(prefix + '/');
  assert.deepEqual(directory(prefix + '/timetable/'), units);
  assert.deepEqual(Object.keys(units).sort(), [...codes].sort());
  for (const [code, entry] of Object.entries(units)) {
    const [route, anchor] = entry.url.split('#');
    assert.equal(route.startsWith('/zh/'), prefix === '/zh' && code !== 'BL02', entry.url);
    assert.equal(entry.lang, route.startsWith('/zh/') ? 'zh-CN' : 'en', code);
    if (anchor) assert(read(route).includes('id="' + anchor + '"'), entry.url);
    assert(indexed.some(item => item.unit === code && item.url.startsWith(route)), 'missing lessons for ' + code);
  }
  assert.equal(units.PH02.url, prefix + '/alevel/as-physics/#unit-2-learning');
  assert.equal(units.FM02.url, prefix + '/alevel/as-further-mathematics/#route-b');
  assert.equal(units.PH04.url, prefix + '/alevel/a2-physics/#ph04-thermal-physics');
  for (const [slug, code] of [['as-physics/dc-circuits-and-potential-dividers', 'PH02'],
    ['as-chemistry/halogens', 'CH01'], ['as-chemistry/kinetics', 'CH02']]) {
    const url = prefix + '/alevel/' + slug + '/';
    assert.equal(indexed.find(item => item.url === url).unit, code);
    assert(read(url).includes('data-pagefind-filter="unit[content]" content="' + code + '"'));
  }
}

console.log('Course shortcuts, bilingual sequences, lesson positions and return anchors passed.');
