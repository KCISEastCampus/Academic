const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, '_site', file), 'utf8');
const home = read('index.html');
const diagrams = read('tests/test.html');
const mermaidScript = /<script\b[^>]*src="[^"]*mermaid\.min\.js"/;
assert(!mermaidScript.test(home), 'Pages without diagrams do not download Mermaid');
for (const file of ['index.html', 'zh/index.html']) {
  const html = read(file);
  assert(!html.includes('/assets/css/fonts/maplemono.css'), `${file}: homepage uses local monospace fonts`);
  assert.equal(html.includes('/assets/css/fonts/chinese.css'), file === 'zh/index.html', `${file}: only the Chinese homepage requests its CJK font stylesheet`);
  assert(html.includes('<meta name="referrer" content="strict-origin-when-cross-origin">'), `${file}: cross-origin navigation uses the origin referrer`);
  const notice = html.match(/<script\b[^>]*src="[^"]*pop_ups\.js"[^>]*>/)?.[0];
  assert(notice?.includes('async'), `${file}: optional notices do not block parsing or DOM readiness`);
}
for (const file of ['index.html', 'zh/index.html', 'zh/alevel/a2-mathematics/mechanics/index.html']) {
  const badge = read(file).match(/<img\b[^>]*id="hitscounter-badge"[^>]*>/)?.[0];
  assert(badge?.includes('loading="lazy"'), `${file}: offscreen third-party counter does not delay page load`);
  assert(badge.includes('referrerpolicy="no-referrer"'), `${file}: the badge omits the HTTP referrer`);
  const counter = new URL(badge.match(/\bsrc="([^"]+)"/)[1].replaceAll('&amp;', '&'));
  const canonical = read(file).match(/<link rel="canonical" href="([^"]+)"/)[1];
  const key = file.startsWith('zh/alevel/') ? canonical : 'academic.kcisec.site';
  assert.equal(counter.origin, 'https://hitscounter.dev');
  assert.equal(counter.searchParams.get('url'), key, `${file}: only the published address or shared homepage key reaches the counter`);
}
assert(/class="language-mermaid"/.test(diagrams), 'The diagram fixture still contains Mermaid blocks');
assert(mermaidScript.test(diagrams), 'Pages with diagrams retain the renderer');
const preload = home.match(/<link\b(?=[^>]*rel="preload")(?=[^>]*href="[^"]*bootstrap\.min\.css")[^>]*>/)?.[0];
assert(preload, 'Bootstrap preload exists');
assert(preload.includes('crossorigin="anonymous"'), 'Preload and stylesheet use the same request mode');
const lesson = read('zh/alevel/a2-physics/capacitance/index.html');
const mathPreload = lesson.match(/<link\b(?=[^>]*rel="preload")(?=[^>]*href="[^"]*tex-chtml\.js")[^>]*>/)?.[0];
assert(mathPreload?.includes('crossorigin="anonymous"'), 'MathJax preload matches the anonymous script request');
assert(!/rel="preload"[^>]*tex-chtml-full\.js/.test(lesson), 'Lessons without full-bundle commands preload the standard bundle');
// The TMUA/ESAT index is a chapter landing page: its intro prose contains no
// MathML/TeX, so it must not request MathJax or preload its fonts/bundle.
const tmuaLanding = read('admissions/tmua-esat/index.html');
assert(!tmuaLanding.includes('/assets/vendor/mathjax/'), 'TMUA landing page does not reference MathJax assets');
assert(!tmuaLanding.includes('window.MathJax'), 'TMUA landing page does not configure MathJax');
assert(!/<script\b[^>]*id="MathJax-script"/.test(tmuaLanding), 'TMUA landing page does not load the MathJax bundle');
assert(!/rel="preload"[^>]*tex-chtml/.test(tmuaLanding), 'TMUA landing page does not preload a MathJax bundle');
assert.equal((tmuaLanding.match(/rel="preload"[^>]*MathJax_[^>]*as="font"/g) || []).length, 0, 'TMUA landing page preloads no MathJax fonts');
// Chapter pages keep MathJax: they are the ones that actually render formulas.
const tmuaChapter = read('admissions/tmua-esat/m2_number/index.html');
assert(/\/assets\/vendor\/mathjax\/3\.2\.2\/es5\/tex-chtml\.js/.test(tmuaChapter), 'TMUA chapter page keeps the MathJax bundle');
assert(/rel="preload"[^>]*tex-chtml\.js/.test(tmuaChapter), 'TMUA chapter page keeps the MathJax bundle preload');
for (const [name, html] of [['lesson', lesson], ['TMUA chapter', tmuaChapter]]) {
  const fonts = [...html.matchAll(/<link\b(?=[^>]*rel="preload")(?=[^>]*as="font")[^>]*href="[^"]*\/MathJax_([^"/]+)\.woff"/g)].map(match => match[1]);
  assert.deepEqual(fonts.sort(), ['Main-Regular', 'Math-Italic', 'Zero'], `${name}: preload the three critical MathJax fonts`);
}
for (const font of ['AMS-Regular', 'Size1-Regular', 'Size2-Regular', 'Size3-Regular']) {
  assert(fs.existsSync(path.join(root, `_site/assets/vendor/mathjax/3.2.2/es5/output/chtml/fonts/woff-v2/MathJax_${font}.woff`)), `${font}: available on demand`);
}
for (const html of [lesson, tmuaChapter, tmuaLanding]) {
  for (const name of ['toc_generator', 'image_modal', 'table_wrapper']) {
    const tag = html.match(new RegExp(`<script\\b[^>]*src="/assets/js/${name}\\.js(?:\\?v=[a-f0-9]{16})?"[^>]*>`, 'g')) || [];
    assert.equal(tag.length, 1, `${name}: exactly one script`);
    assert.match(tag[0], /\bdefer\b/);
    assert.doesNotMatch(tag[0], /\basync\b/);
  }
}
// Cached HTML must ask for the exact served bytes, including for the matching preload.
const timetable = read('timetable/index.html');
for (const [asset, pages] of [
  ['assets/css/style.css', [home, lesson, tmuaChapter, timetable]],
  ['assets/css/home.css', [home, read('zh/index.html'), read('alevel/index.html'), read('zh/igcse/index.html')]],
  ['assets/css/subject.css', [lesson, tmuaChapter]],
  ['assets/css/reading.css', [read('alevel/a2-physics/index.html'), read('zh/alevel/a2-physics/index.html'),
    read('alevel/as-mathematics/index.html'), read('zh/alevel/as-mathematics/algebra/index.html')]],
  ['assets/css/course-navigation.css', [lesson, read('alevel/a2-physics/index.html'), read('zh/igcse/biology/index.html')]],
  ['assets/css/tmua-notes.css', [tmuaLanding, tmuaChapter]],
  ['assets/css/exam-timetable.css', [home, timetable]],
  ['assets/js/search.js', [home, lesson, tmuaChapter, timetable]],
  ['assets/js/forum.js', [home, read('zh/revision/index.html'), read('student-council/events/index.html')]],
  ['assets/js/interactive_effects.js', [home, lesson, tmuaChapter, timetable]],
  ['assets/js/toc_generator.js', [lesson, tmuaLanding, tmuaChapter]],
  ['assets/js/image_modal.js', [lesson, tmuaLanding, tmuaChapter]],
  ['assets/js/table_wrapper.js', [lesson, tmuaLanding, tmuaChapter]],
  ['assets/js/image_lazy_load.js', [lesson, tmuaLanding, tmuaChapter]],
  ['assets/js/tmua-math.js', [tmuaChapter, tmuaLanding]],
  ['assets/js/exam_timetable.js', [timetable]]
]) {
  const hash = createHash('sha256').update(fs.readFileSync(path.join(root, '_site', asset))).digest('hex').slice(0, 16);
  for (const html of pages) {
    const urls = [...html.matchAll(/\b(?:href|src)="(\/assets\/[^"?]+)([^\"]*)"/g)]
      .filter(([, file]) => file === '/' + asset);
    assert.equal(urls.length, asset === 'assets/css/style.css' ? 2 : 1, `${asset}: expected tag count`);
    for (const [, , query] of urls) assert.equal(query, `?v=${hash}`, `${asset}: the cache key matches the content`);
  }
}
// Run the layout's inline registration as the parser does, before the deferred script defines the function.
const init = [...lesson.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(match => match[1].includes('generateTOC'))?.[1];
assert(init, 'Ordinary lessons register TOC initialization');
const document = new EventTarget();
const window = {};
vm.runInNewContext(init, { document, window });
let calls = 0;
window.generateTOC = () => { calls++; };
assert.equal(calls, 0);
document.dispatchEvent(new Event('DOMContentLoaded'));
assert.equal(calls, 1, 'The first generation runs after deferred scripts and the DOM are ready');
for (const html of [tmuaChapter, tmuaLanding]) assert(!html.includes(init.trim()), 'TMUA keeps its own TOC initialization');
for (const [file, absent] of [
  ['docs/universal_math_guide.html', '/docs/'],
  ['tests/formula_test.html', '/tests/'],
  ['tests/test.html', '/tests/']
]) {
  const breadcrumb = read(file).match(/<nav\b[^>]*class="site-breadcrumb"[^>]*>[\s\S]*?<\/nav>/)?.[0];
  assert(breadcrumb, `${file}: breadcrumb exists`);
  assert(!breadcrumb.includes(`href="${absent}"`), `${file}: nonexistent parent is not a link`);
}
console.log('Frontend loading passed: nonblocking notices, lazy counters, conditional diagrams, reusable style preload and valid parent breadcrumbs.');
