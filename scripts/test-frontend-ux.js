const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// Match alternate Jekyll destinations without consulting an older _site.
const siteArg = process.argv.find(arg => arg.startsWith('--site-dir='));
const site = path.resolve(__dirname, '..', siteArg ? siteArg.slice('--site-dir='.length) : '_site');
const read = file => fs.readFileSync(path.join(site, file), 'utf8');

// The English navigation can lead to a Chinese-only text. Identify it before the click.
assert.match(read('index.html'), /href="\/study-methods\/"[^>]*>[^<]*<span[^>]*>Study methods<\/span> · Chinese original/);
assert.match(read('index.html'), /TMUA &amp; ESAT · Chinese notes/);
for (const file of ['index.html', 'alevel/index.html']) {
  assert.match(read(file), /Calculator guide · Chinese only/, file);
}
for (const file of ['zh/index.html', 'zh/alevel/index.html']) {
  assert.match(read(file), /8 份英文 PDF 导图/, file);
}
assert.match(read('alevel/a2-further-mathematics/linear-equations/index.html'), /fx-CG50 matrix guide \(Chinese only\)/);
for (const file of ['study-methods/index.html', 'zh/study-methods/index.html']) {
  assert.match(read(file), /aria-describedby="siteLanguageScope"/);
  assert.match(read(file), /id="siteLanguageScope" data-ui="original_language_note"/);
}

for (const file of ['index.html', 'zh/index.html', 'alevel/index.html', 'igcse/index.html',
  'timetable/index.html', 'zh/timetable/index.html', 'contributors/index.html',
  'zh/alevel/a2-physics/capacitance/index.html', 'alevel/fx-cg50/index.html', 'admissions/tmua-esat/index.html']) {
  const html = read(file);
  assert.equal((html.split('</head>')[0].match(/<title>/g) || []).length, 1, file + ': one document title');
  assert.equal((html.match(/<meta name="description"/g) || []).length, 1, file + ': one page summary');
  if (html.includes('subject-page-title')) assert.match(html, /<h1\b[^>]*class="subject-page-title"[^>]*data-pagefind-body/, `${file}: full lesson title is searchable`);
  for (const id of ['search-input', 'search-results', 'siteSearchDialog']) {
    assert.equal(html.split(`id="${id}"`).length - 1, 1, `${file}: exactly one ${id}`);
  }
  assert.equal((html.match(/<main\b/g) || []).length, 1, `${file}: one main landmark, including embedded notes`);
  assert(html.indexOf('class="skip-link') < html.indexOf('<nav class="site-nav"'), `${file}: skip link precedes the navigation`);
  const target = html.match(/class="skip-link[^"]*" href="#([^"]+)"/)[1];
  assert(new RegExp(`id="${target}"[^>]*tabindex="-1"`).test(html), `${file}: skip target accepts focus`);
  assert(html.includes('role="status"'), `${file}: search announces results`);
  assert(html.includes('aria-controls="siteNavLinks"'), `${file}: navigation toggle names its panel`);
}
// Snapshot destinations, not copy: descriptions may change without changing the resources.
const homepageDestinations = [
  ['/alevel/as-mathematics/', '/zh/alevel/as-mathematics/'],
  ['/alevel/as-further-mathematics/', '/zh/alevel/as-further-mathematics/'],
  ['/alevel/as-chemistry/', '/zh/alevel/as-chemistry/'],
  ['/alevel/as-physics/', '/zh/alevel/as-physics/'],
  ['/alevel/as-economics/', '/zh/alevel/as-economics/'],
  ['/alevel/as-biology/', null],
  ['/alevel/a2-mathematics/', '/zh/alevel/a2-mathematics/'],
  ['/alevel/a2-mathematics/statistics', '/zh/alevel/a2-mathematics/statistics/'],
  ['/alevel/a2-mathematics/mechanics', '/zh/alevel/a2-mathematics/mechanics/'],
  ['/alevel/a2-further-mathematics/', '/zh/alevel/a2-further-mathematics/'],
  ['/alevel/a2-further-mathematics/statistics/', '/zh/alevel/a2-further-mathematics/statistics/'],
  ['/alevel/a2-physics/', '/zh/alevel/a2-physics/'],
  ['/alevel/a2-chemistry/', '/zh/alevel/a2-chemistry/'],
  ['/alevel/a2-biology/', '/zh/alevel/a2-biology/'],
  ['/alevel/fx-cg50/', null],
  ['/igcse/mathematics/', '/zh/igcse/mathematics/'],
  ['/igcse/physics/', '/zh/igcse/physics/'],
  ['/igcse/chemistry/', '/zh/igcse/chemistry/'],
  ['/igcse/biology/', '/zh/igcse/biology/']
];
for (const file of ['index.html', 'zh/index.html', 'alevel/index.html', 'igcse/index.html',
  'zh/alevel/index.html', 'zh/igcse/index.html']) {
  const html = read(file);
  const chinese = file.startsWith('zh/');
  const homepage = file === 'index.html' || file === 'zh/index.html';
  const tools = [...html.matchAll(/<a [^>]*class="modern-subject-card paperpick-tool"[^>]*>/g)];
  assert.equal(tools.length, file.includes('igcse/') ? 0 : 1);
  if (tools.length) assert(tools[0][0].includes('https://paperpick.app/?utm_source=academic&amp;utm_medium=referral&amp;utm_content=tools'));
  const cards = Array.from(html.matchAll(/<a\b([^>]*class="modern-subject-card"[^>]*)>([\s\S]*?)<\/a>/g));
  assert.equal(cards.length, homepage ? 19 : file.includes('alevel/') ? 15 : 4, `${file}: preserve existing cards and expose FM04`);
  if (homepage) {
    assert.equal((html.match(/class="directory-column /g) || []).length, 4, file + ': three stages and the calculator guide');
    for (const group of ['as', 'a2', 'igcse']) {
      assert(html.includes(`href="#${group}-courses"`));
      assert(html.includes(`id="${group}-courses"`));
    }
    assert.deepEqual(cards.map(card => card[1].match(/href="([^"]+)"/)[1]),
      homepageDestinations.map(([en, zh]) => chinese ? zh || en : en), `${file}: preserve every card destination and its order`);
  } else {
    const level = file.includes('alevel/') ? 'alevel' : 'igcse';
    assert(html.includes('<body class="home-page level-page">'), `${file}: use the homepage card styles`);
    assert.match(html, /<header class="container text-center py-3" role="banner">/, `${file}: center the overview title`);
    assert.deepEqual(cards.map(card => card[1].match(/href="([^"]+)"/)[1]),
      homepageDestinations.filter(([en]) => en.startsWith(`/${level}/`)).map(([en, zh]) => chinese ? zh || en : en),
      `${file}: course discovery follows the homepage order and destinations`);
    if (level === 'alevel') {
      for (const group of ['as', 'a2', 'tools']) {
        assert(html.includes(`id="${group}-courses"`), `${file}: retain stage navigation`);
      }
    }
  }
  cards.forEach(card => {
    assert(!card[2].includes('meta-text'), `${file}: course cards match the homepage without subtitles`);
    assert(card[2].match(/<div class="card-title">([^<]+)<\/div>/)?.[1].trim(), `${file}: course cards have visible names`);
  });
}
const index = JSON.parse(read('assets/search.json'));
// Sharing a course should identify that lesson, not a generic site or textbook citation.
for (const item of index.filter(row => /^\/(?:zh\/)?(?:alevel|igcse)\//.test(row.url))) {
  const summary = item.description || '';
  assert(summary.trim(), item.url + ': a meaningful summary');
  assert.doesNotMatch(summary, /^(?:Textbook:|Read the explanation and complete example|先读懂解释和完整示范|Attempt each task before opening)|printed pp\. \d/i, item.url);
}
for (const [stage, word] of [['as', 'tangents'], ['a2', 'chain']]) {
  const url = '/alevel/' + stage + '-mathematics/differentiation/';
  const entry = index.find(row => row.url === url);
  assert(entry.title.includes(stage.toUpperCase()), url + ': distinguish the level in search and tabs');
  assert(entry.description.includes(word));
  const head = read(url.slice(1) + 'index.html').split('</head>')[0];
  assert(head.includes('<title>' + entry.title + ' |'));
  assert(head.includes('name="description" content="' + entry.description + '"'));
  assert(head.includes('data-pagefind-meta="description[content]" content="' + entry.description + '"'));
}

assert(index.every(item => ['en', 'zh-CN'].includes(item.lang)), 'Fallback language metadata is explicit');
assert(!index.some(item => /^\/(?:tests|docs|admin)\//.test(item.url)), 'Keep internal material out of fallback results');
for (const file of ['docs/universal_math_guide.html', 'tests/test.html']) {
  assert.match(read(file), /data-pagefind-ignore="all"/);
}
for (const prefix of ['', '/zh']) {
  const unit = index.find(item => item.url === prefix + '/alevel/a2-physics/');
  const heat = index.find(item => item.url === prefix + '/alevel/a2-physics/thermal-physics/');
  assert.deepEqual(unit.topics['start-learning'].terms, [['PH03']]);
  assert.deepEqual(unit.topics['ph04-thermal-physics'].terms, [['PH04']]);
  assert.equal(heat.unit, 'PH04');
  assert(heat.topics['specific-heat-and-latent-heat'].terms.some(([zh, en]) => zh === '比热容' && en === 'specific heat capacity'));
}
for (const item of index.filter(item => item.topics)) {
  const html = read(item.url.slice(1) + 'index.html');
  assert(html.includes('data-pagefind-meta="topics[content]"'));
  for (const id of Object.keys(item.topics)) {
    assert(html.includes('id="' + id + '"'), item.url + ': search anchor exists for ' + id);
  }
}
for (const [url, section] of [
  ['/zh/alevel/a2-physics/capacitance/', 'A2 物理'],
  ['/alevel/a2-mathematics/mechanics/', 'A2 Math - Mechanics']
]) {
  const item = index.find(item => item.url.replace(/\/$/, '') === url.replace(/\/$/, ''));
  assert.equal(item?.section, section, 'Search uses the most specific course name');
  const page = read(url.slice(1) + 'index.html');
  assert(page.includes(`data-pagefind-meta="section[content]" content="${section}"`), 'Both search engines receive the same course context');
  if (url.includes('capacitance')) {
    assert(item.description.startsWith('解释电容器如何储存电荷和能量'), 'Prefer a full introduction over clipped query context');
    assert(page.includes('data-pagefind-meta="description[content]" content="解释电容器如何储存电荷和能量'), 'Pagefind receives the same complete introduction');
  }
}

function luminance(hex) {
  const rgb = hex.match(/[a-f\d]{2}/gi).map(channel => parseInt(channel, 16) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
const themes = read('assets/css/variables.css').split('html[data-bs-theme="dark"]');
for (const theme of themes) {
  const token = name => theme.match(new RegExp(`--${name}: (#[a-f\\d]{6})`))[1];
  const pairs = [
    ...['link-text', 'link-hover', 'muted', 'ink'].map(name => [name, ['bg', 'surface', 'surface-hover']]),
    ['caption', ['subtle-bg', 'surface']],
    ['on-accent', ['link-text', 'link-hover', 'accent-al-text', 'accent-ig-text', 'accent-a2-text']]
  ];
  for (const [link, backgrounds] of pairs) {
    for (const background of backgrounds) {
      const values = [luminance(token(link)), luminance(token(background))].sort((a, b) => b - a);
      assert((values[0] + 0.05) / (values[1] + 0.05) >= 4.5, `${link} on ${background} meets 4.5:1`);
    }
  }
}
for (const face of ['source-serif', 'noto-serif-sc']) {
  const font = fs.readFileSync(path.join(site, 'assets/fonts/display', face + '.woff2'));
  assert.equal(font.toString('ascii', 0, 4), 'wOF2', 'The display font is served locally');
  assert.match(read('assets/fonts/display/' + face + '-OFL.txt'), /SIL OPEN FONT LICENSE/i);
}
console.log('Frontend UX passed: shared search, landmarks/skip links, course discovery, bilingual card names and destinations, fallback language and link contrast.');
