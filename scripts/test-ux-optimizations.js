// Run after the Jekyll build, with Playwright available on Node's module path.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const site = path.join(root, '_site');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const image = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="steelblue"/></svg>';
const requests = [];
const languageTag = read('_site/tests/test.html').match(/<script defer src="[^"]*\/site-language\.js\?v=[a-f0-9]+"><\/script>/)[0];
const chapterPath = '/admissions/tmua-esat/m2_number/';
const fixture = (lang, runtime) => `<!doctype html><html lang="${lang}"><head>
<link rel="stylesheet" href="/assets/vendor/bootstrap/5.3.3/css/bootstrap.min.css">
<link rel="stylesheet" href="/assets/css/variables.css">
<link rel="stylesheet" href="/assets/css/style.css">
${runtime ? languageTag : ''}
<script defer src="/assets/js/image_lazy_load.js"></script>
<script defer src="/assets/js/interactive_effects.js"></script>
</head><body>${runtime ? '<select id="siteLanguage"><option value="en">English</option><option value="zh-CN">Chinese</option></select>' : ''}<main id="content-container">
<form id="form"><pre><code id="plain">  const value = &lt;tag&gt;;\n\treturn value;\n</code></pre></form>
<div class="highlight"><pre class="highlight"><code id="rouge"><span>print</span>("hello")\n</code></pre></div>
<pre><code class="language-mermaid">graph TD; A--&gt;B;</code></pre>
<a id="pdf" href="/paper.PDF?download=1#page=2" target="_blank"><span>Paper</span></a>
<a id="non-pdf" href="/notes.html">Notes</a>
<img id="cached" src="data:image/svg+xml,${encodeURIComponent(image)}" width="160" height="90">
<div style="height:8000px"></div>
<img id="far" loading="lazy" src="/image/far.svg" width="160" height="90" alt="Far image">
<img id="broken" loading="lazy" src="/image/broken.svg" width="160" height="90" alt="Missing image">
<picture><source srcset="/image/picture.svg 1x"><img id="picture" loading="lazy" src="/image/fallback.svg" srcset="/image/responsive.svg 1x" width="160" height="90" alt="Picture"></picture>
<img id="ignored" data-lazy-ignore src="/image/ignored.svg" width="160" height="90">
<img id="eager" loading="eager" src="/image/eager.svg" width="160" height="90">
<div style="height:8000px"></div>
<img id="print" loading="lazy" src="/image/print.svg" width="160" height="90" alt="Print image">
</main></body></html>`;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/ux-fixture') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(fixture(url.searchParams.get('lang') || 'en', url.searchParams.has('runtime')));
  }
  if (url.pathname.startsWith('/image/')) {
    requests.push(url.pathname);
    res.setHeader('Content-Type', 'image/svg+xml');
    res.statusCode = url.pathname.endsWith('/broken.svg') ? 404 : 200;
    return res.end(image);
  }
  const file = path.join(site, url.pathname, url.pathname.endsWith('/') ? 'index.html' : '');
  if (!file.startsWith(site + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.statusCode = 404;
    return res.end();
  }
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.woff': 'font/woff', '.woff2': 'font/woff2' };
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

(async () => {
  // Check generated HTML, including a subjects page without the mathjax flag.
  for (const [file, expected] of [
    ['_site/index.html', 0], ['_site/tests/test.html', 0],
    ['_site/tests/formula_test.html', 3]
  ]) {
    const html = read(file);
    assert.equal((html.match(/<link[^>]*rel="preload"[^>]*MathJax_[^>]*as="font"/g) || []).length, expected, file);
  }
  const content = read('_site/alevel/fx-cg50/index.html').split('id="content-container"')[1].split('<div id="toc"')[0];
  for (const [tag] of content.matchAll(/<img\b[^>]*>/g)) {
    assert.equal((tag.match(/\bloading=/g) || []).length, 1, 'Exactly one native loading attribute');
  }
  const tmuaSource = read('admissions/tmua-esat/index.html');
  const tmuaBuilt = read('_site' + chapterPath + 'index.html');
  const problemData = html => JSON.parse(html.match(/const PROBLEMS = (.*);/)[1]);
  const chapterProblems = problemData(tmuaBuilt);
  assert.deepEqual(chapterProblems, Object.fromEntries(Object.entries(problemData(tmuaSource)).filter(([id]) => id.startsWith('m2-'))), 'The split chapter preserves its full inline question data');
  const tmuaScript = [...tmuaBuilt.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
    .find(([, body]) => body.includes('const PROBLEMS = '))[1];
  new vm.Script(tmuaScript, { filename: 'built-tmua-notes.js' });
  const illustratedProblem = Object.values(chapterProblems)
    .find(problem => /<img /.test(problem.question + problem.solution + problem.answer));
  assert(illustratedProblem, 'Exercise the real inline image markup');
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const fixtureUrl = origin + '/ux-fixture';
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(fixtureUrl);
    await page.waitForFunction(() => document.querySelector('#far')?.dataset.lazyPending === 'true');
    assert(!requests.includes('/image/far.svg'), 'Offscreen image is not requested during parsing or initialization');
    assert(!requests.includes('/image/picture.svg'), 'Offscreen picture source is deferred');
    assert(!requests.includes('/image/print.svg'));
    assert.equal(await page.locator('#ignored').getAttribute('data-lazy-initialized'), null);
    assert.equal(await page.locator('#eager').getAttribute('data-lazy-initialized'), null);
    assert.equal(await page.locator('#cached').getAttribute('src'), `data:image/svg+xml,${encodeURIComponent(image)}`);

    assert.equal(await page.locator('.copy-btn').count(), 2, 'Plain and Rouge code have one button each; Mermaid is untouched');
    await page.evaluate(() => {
      document.querySelector('#form').addEventListener('submit', () => { throw Error('Unexpected form submission'); });
      document.addEventListener('click', event => event.preventDefault());
    });
    await page.locator('#plain').locator('..').locator('..').getByRole('button', { name: 'Copy code' }).click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(copied.replace(/\r\n/g, '\n'), '  const value = <tag>;\n\treturn value;\n');
    await page.getByRole('button', { name: 'Copied', exact: true }).waitFor();
    await page.waitForFunction(() => !document.querySelector('#plain').closest('.code-wrapper').querySelector('button').disabled);
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    });
    await page.locator('#rouge').locator('..').locator('..').getByRole('button', { name: 'Copy code' }).click();
    await page.getByRole('button', { name: /Copy failed/ }).waitFor();

    await page.locator('#pdf span').click();
    assert.equal(await page.locator('#pdf').getAttribute('aria-busy'), 'true');
    assert.equal(await page.locator('#pdf .pdf-loader').textContent(), 'Loading...');
    await page.locator('#pdf').click();
    assert.equal(await page.locator('#pdf .pdf-loader').count(), 1, 'Repeated activation does not duplicate the loader');
    await page.waitForFunction(() => !document.querySelector('#pdf').hasAttribute('aria-busy'));
    await page.locator('#pdf').dispatchEvent('click', { button: 0, ctrlKey: true });
    assert.equal(await page.locator('#pdf .pdf-loader').count(), 0, 'Modified clicks preserve browser behavior');
    await page.locator('#non-pdf').click();
    assert.equal(await page.locator('.pdf-loader').count(), 0);

    await page.locator('#far').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => ['far', 'broken', 'picture'].every(id =>
      document.getElementById(id).classList.contains('is-lazy-loaded')));
    assert(requests.includes('/image/far.svg'));
    assert(requests.includes('/image/picture.svg'));
    assert.equal(await page.locator('#picture').evaluate(img => img.currentSrc), origin + '/image/picture.svg');
    await page.waitForFunction(() => getComputedStyle(document.getElementById('broken')).opacity === '1');
    assert.equal(await page.locator('#broken').getAttribute('data-lazy-pending'), null, 'Image errors clear the hidden state');
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    await page.waitForFunction(() => document.getElementById('print').classList.contains('is-lazy-loaded'));
    assert(requests.includes('/image/print.svg'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await page.locator('#far').evaluate(img => getComputedStyle(img).transitionDuration), '0s');
    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.locator('.copy-btn').first().evaluate(btn => getComputedStyle(btn).display), 'none');
    await page.emulateMedia({ media: 'screen' });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(fixtureUrl + '?lang=zh-CN');
    await page.getByRole('button', { name: '\u590d\u5236\u4ee3\u7801', exact: true }).first().waitFor();
    await page.locator('#pdf').click();
    assert.equal(await page.locator('#pdf .pdf-loader').textContent(), '\u52a0\u8f7d\u4e2d...');
    assert.equal(await page.locator('.copy-btn').first().evaluate(btn => getComputedStyle(btn).opacity), '1');
    await page.locator('.copy-btn').first().focus();
    assert.equal(await page.locator('.copy-btn').first().evaluate(btn => document.activeElement === btn), true);
    assert.deepEqual(errors, [], 'No uncaught browser errors');

    await page.goto(fixtureUrl + '?runtime=1');
    await page.locator('#siteLanguage').selectOption('zh-CN');
    assert.equal(await page.locator('html').getAttribute('lang'), 'en', 'Interface language changes without replacing the English document');
    const copy = page.locator('.copy-btn').first();
    const translated = key => page.evaluate(key => window.siteLanguage.text(key), key);
    assert.equal(await copy.getAttribute('aria-label'), await translated('copy_code'));
    assert.equal(await copy.getAttribute('title'), await translated('copy_clipboard'));
    await copy.click();
    await page.getByRole('button', { name: '\u5df2\u590d\u5236', exact: true }).waitFor();
    await page.locator('#siteLanguage').selectOption('en');
    assert.equal(await copy.getAttribute('aria-label'), '\u5df2\u590d\u5236', 'Changing language preserves active copy feedback');
    await page.waitForFunction(() => !document.querySelector('.copy-btn').disabled);
    assert.equal(await copy.getAttribute('aria-label'), await translated('copy_code'), 'Reset follows the current language');
    await page.locator('#siteLanguage').selectOption('zh-CN');
    await page.locator('#pdf').click();
    assert.equal(await page.locator('#pdf .pdf-loader').textContent(), await translated('loading_pdf'));
    await page.locator('#siteLanguage').selectOption('en');
    assert.equal(await page.locator('#pdf .pdf-loader').textContent(), await translated('loading_pdf'));
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }));
    await copy.click();
    await page.getByRole('button', { name: /Copy failed/ }).waitFor();
    await page.waitForFunction(() => !document.querySelector('.copy-btn').disabled);
    assert.equal(await copy.getAttribute('aria-label'), await translated('copy_code'));
    assert.deepEqual(errors, [], 'Language switching produces no browser errors');

    const fallback = await context.newPage();
    await fallback.addInitScript(() => { delete window.IntersectionObserver; });
    await fallback.goto(fixtureUrl);
    assert.equal(await fallback.locator('#far').getAttribute('data-lazy-pending'), null);
    assert.equal(await fallback.locator('#far').getAttribute('src'), '/image/far.svg');
    await fallback.locator('#far').scrollIntoViewIfNeeded();
    await fallback.waitForFunction(() => document.getElementById('far').naturalWidth > 0);
    const noScript = await browser.newContext({ javaScriptEnabled: false });
    const staticPage = await noScript.newPage();
    await staticPage.goto(fixtureUrl);
    assert.equal(await staticPage.locator('#far').getAttribute('src'), '/image/far.svg');
    assert.equal(await staticPage.locator('#far').evaluate(img => getComputedStyle(img).opacity), '1');
    const algebra = '/zh/alevel/as-mathematics/algebra/';
    await staticPage.goto(origin + algebra, { waitUntil: 'domcontentloaded' });
    assert.equal(await staticPage.locator('html').getAttribute('lang'), 'zh-CN');
    assert(await staticPage.locator('main #l01').isVisible());
    assert(await staticPage.locator('#siteLanguage').isHidden());
    assert.equal(await staticPage.locator('#languageSwitch').getAttribute('hreflang'), 'en');
    const prerequisite = staticPage.locator('#l01-prerequisite');
    assert.equal(await prerequisite.getAttribute('open'), null);
    await prerequisite.locator('summary').click();
    assert(await prerequisite.locator('p').first().isVisible(), 'Native disclosure opens with JavaScript disabled');
    await staticPage.locator('#languageSwitch').click();
    assert.equal(new URL(staticPage.url()).pathname, '/alevel/as-mathematics/algebra/');
    assert.equal(await staticPage.locator('html').getAttribute('lang'), 'en');
    // A shared Chinese original offers a choice of interface, even without JS.
    for (const width of [320, 390, 1366]) {
      await staticPage.setViewportSize({ width, height: 780 });
      await staticPage.goto(origin + '/study-methods/');
      for (const [prefix, label, scope] of [['/zh', '中文界面', 'Chinese original'], ['', 'English UI', '正文为中文原文']]) {
        const switcher = staticPage.locator('#languageSwitch');
        assert((await switcher.innerText()).includes(label));
        assert((await switcher.innerText()).includes(scope));
        assert(await staticPage.locator('.site-language-settings').isHidden());
        assert(await staticPage.locator('#siteNavLinks a').first().isVisible());
        assert(await staticPage.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'No-JS interface fits ' + width);
        await switcher.click();
        assert.equal(new URL(staticPage.url()).pathname, prefix + '/study-methods/');
      }
      for (const path of ['/alevel/as-biology/', '/alevel/fx-cg50/', '/admissions/tmua-esat/']) {
        // With scripting disabled DOMContentLoaded can precede the linked CSS.
        // Measure the styled document after the fonts, even on a cold build.
        await staticPage.goto(origin + path, { waitUntil: 'load' });
        await staticPage.evaluate(async () => { await document.fonts.ready; });
        assert(await staticPage.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), path + ' at ' + width);
      }
    }
    await noScript.close();

    const tmuaPage = await context.newPage();
    const tmuaErrors = [];
    tmuaPage.on('pageerror', error => tmuaErrors.push(error.message));
    await tmuaPage.route('**/assets/vendor/mathjax/**', route => route.abort());
    await tmuaPage.goto(origin + '/admissions/tmua-esat/', { waitUntil: 'domcontentloaded' });
    assert.equal(await tmuaPage.locator('#mode-toggle').count(), 0, 'The chapter index has no inactive mode switch');
    for (const [module, prefix, count] of [['Mathematics 1', 'M', 7], ['Mathematics 2', 'MM', 8], ['Physics', 'P', 7]]) {
      const group = tmuaPage.locator('.tmua-chapter-group').filter({ has: tmuaPage.getByRole('heading', { name: new RegExp(module) }) });
      const labels = await group.locator('.tmua-chapter-card-label').allInnerTexts();
      assert.deepEqual(labels, Array.from({ length: count }, (_, i) => prefix + (i + 1)), module);
    }
    await tmuaPage.locator('.tmua-chapter-card[href="' + chapterPath + '"]').click();
    await tmuaPage.waitForURL(origin + chapterPath, { waitUntil: 'domcontentloaded' });
    assert(await tmuaPage.locator('#m2_number_f').isVisible());
    await tmuaPage.locator('.toc-content [data-toc-link]').first().waitFor({ state: 'attached' });
    assert.equal(await tmuaPage.locator('#content-container img[data-fig]').count(), 0, 'The notes script hydrates the chapter figures');
    assert(await tmuaPage.locator('figure.fig img[src]').count() > 0);
    await tmuaPage.locator('#mode-toggle').click();
    assert.equal(await tmuaPage.locator('body').evaluate(body => body.classList.contains('mode-concise')), true);
    const concise = await tmuaPage.evaluate(() => {
      const content = document.getElementById('content-container');
      return {
        headings: [...content.querySelectorAll(content.dataset.tocHeadings)].map(heading => '#' + heading.id),
        links: [...document.querySelectorAll('.toc-content [data-toc-link]')].map(link => link.getAttribute('href'))
      };
    });
    assert(concise.headings.length > 0);
    assert.deepEqual(concise.links, concise.headings, 'TOC links refresh for the selected notes mode');
    assert(await tmuaPage.locator('#m2_number_f').isHidden());
    assert(await tmuaPage.locator('#m2_number_c').isVisible());
    await tmuaPage.reload({ waitUntil: 'domcontentloaded' });
    assert(await tmuaPage.locator('#m2_number_c').isVisible(), 'The concise notes preference survives reload');
    assert(await tmuaPage.locator('#m2_number_f').isHidden());
    await tmuaPage.locator('#mode-toggle').click();
    assert(await tmuaPage.locator('#m2_number_f').isVisible());
    assert(await tmuaPage.locator('#m2_number_c').isHidden());
    await tmuaPage.locator('.prob-btn[data-pid="' + illustratedProblem.id + '"]:visible').first().click();
    await tmuaPage.locator('#panel.open').waitFor();
    assert(await tmuaPage.locator('#panel-body img[src]').count() > 0, 'Problem figures hydrate when the panel opens');
    assert.equal(await tmuaPage.locator('#panel-body img[data-fig]').count(), 0);
    await tmuaPage.locator('#panel-close').click();
    assert.equal(await tmuaPage.locator('#panel.open').count(), 0);
    assert.deepEqual(tmuaErrors, [], 'The built TMUA page has no script errors');

    const unavailable = await browser.newPage();
    await unavailable.route('**/assets/js/site-language.js*', route => route.abort());
    await unavailable.route('**/pagefind/**', route => route.abort());
    const scriptErrors = [];
    unavailable.on('pageerror', error => scriptErrors.push(error.message));
    for (const [url, language, alternate] of [
      ['/', 'en', '/zh/'], ['/zh/', 'zh-CN', '/'],
      [algebra, 'zh-CN', '/alevel/as-mathematics/algebra/'],
      ['/alevel/fx-cg50/', 'zh-CN', null]
    ]) {
      await unavailable.goto(origin + url, { waitUntil: 'domcontentloaded' });
      assert(await unavailable.locator('#siteLanguage').isHidden());
      assert(await unavailable.locator('main').isVisible());
      assert.equal(await unavailable.locator('[data-ui="home"]').first().textContent(), language === 'en' ? 'Home' : '首页');
      const link = unavailable.locator('#languageSwitch');
      if (alternate) {
        assert(await link.isVisible());
        assert.equal(await link.getAttribute('href'), alternate);
      } else {
        assert.equal(await link.count(), 0);
      }
      const chineseStyles = await unavailable.locator('link[rel="stylesheet"][href="/assets/css/fonts/chinese.css"]').count();
      assert.equal(chineseStyles, url === '/' ? 0 : 1);
      if (url === '/') {
        const families = await unavailable.evaluate(() => getComputedStyle(document.body).fontFamily);
        for (const font of ['PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC']) assert(families.includes(font));
      }
      if (url === algebra) {
        await unavailable.locator('.toc-content a[href="#l02"]').click();
        assert.equal(new URL(unavailable.url()).hash, '#l02');
        await unavailable.locator('[data-open-search]').first().click();
        await unavailable.locator('#search-input').fill('代数');
        const results = unavailable.locator('#search-results a');
        await results.first().waitFor();
        assert((await results.first().getAttribute('href')).includes('/zh/'));
        const status = unavailable.locator('#search-status');
        // The bundled fallback index has more than ten distinct algebra pages.
        const pages = JSON.parse(read('_site/assets/search.json')).filter(item =>
          item.title.includes('代数') || item.content.includes('代数'));
        assert(new Set(pages.map(item => item.url.replace(/^\/zh\//, '/'))).size > 10);
        assert.equal(await results.count(), 10);
        const limitMessage = await status.getAttribute('data-search_limit');
        assert.equal(await status.textContent(), limitMessage.replace('%count%', '10'));
        await unavailable.locator('#search-input').press('Escape');
        assert(await unavailable.locator('#siteSearchDialog').isHidden());
      }
    }
    assert.deepEqual(scriptErrors, [], 'Shared language resource failure preserves static content, TOC and search');
    await require('./check-exam-timetable')(browser, origin);
    await require('./check-study-routes')(browser, origin);
    await require('./check-council-routes')(browser, origin);
    console.log('Bilingual question search, lesson checks, PaperPick filters and revision routes passed.');
    console.log('UX browser checks passed for the timetable, Student Council, TMUA index and chapter controls, conditional fonts, images, print, PDFs, clipboard, keyboard and mobile controls, no-JS lessons, and static language, TOC and search fallbacks.');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => {
  console.error(error);
  server.close();
  process.exitCode = 1;
});
