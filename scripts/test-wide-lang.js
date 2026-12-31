// Run after Jekyll build: node scripts/test-wide-lang.js [--site-dir=PATH]
// All Chromium requests are fulfilled from files or fixtures, or aborted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const site = path.resolve(__dirname, '..', process.argv.find(arg => arg.startsWith('--site-dir='))?.slice(11) || '_site');
const origin = 'http://127.0.0.1:49471';
const read = name => fs.readFileSync(path.join(site, name), 'utf8');
const missing = '/zh/alevel/as-physics/missing-lesson/?from=review#task-2';
const stats = '/alevel/a2-mathematics/statistics/';
const desktop = { width: 1360, height: 900 };
const mobile = { width: 390, height: 844 };

function checkPairs() {
  const script = read('assets/js/site-language.js');
  const { pairs } = JSON.parse(script.match(/const config = (\{[\s\S]*?\n\})\s*;/)[1]);
  const seen = new Set();
  for (const pair of pairs) {
    for (const lang of ['en', 'zh-CN']) {
      const url = pair[lang];
      assert(!seen.has(url), 'Multiple pairings for ' + url);
      seen.add(url);
      const html = read(url + 'index.html');
      const other = lang === 'en' ? 'zh-CN' : 'en';
      assert.equal(html.match(/<html\b[^>]*\blang="([^"]+)"/)?.[1], lang, url);
      const link = html.match(/<a\b[^>]*\bid="languageSwitch"[^>]*>/)?.[0];
      assert(link?.includes('href="' + pair[other] + '"') && link.includes('hreflang="' + other + '"'), url);
    }
  }
  console.log('PASS reciprocal language links on ' + pairs.length + ' pairs');
}

function localFiles(route) {
  const req = route.request();
  const url = new URL(req.url());
  if (url.origin !== origin || req.method() !== 'GET') return route.abort();
  if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
  if (url.pathname.startsWith('/pagefind/')) return route.fulfill({ status: 404 });
  if (url.pathname === '/assets/search.json') {
    return route.fulfill({ json: [{ url: '/alevel/', title: 'localtest', lang: 'en', content: 'localtest' }] });
  }
  if (url.pathname === '/assets/practice-search.json') return route.fulfill({ json: {} });
  const name = decodeURIComponent(url.pathname.slice(1)) + (url.pathname.endsWith('/') ? 'index.html' : '');
  const file = path.resolve(site, name);
  if (!file.startsWith(site + path.sep)) return route.abort();
  const exists = fs.existsSync(file) && fs.statSync(file).isFile();
  if (req.resourceType() === 'document') {
    const body = read(exists ? name : '404.html').replace(/<link[^>]+(?:preconnect|dns-prefetch)[^>]*>/gi, '');
    return route.fulfill({ status: exists ? 200 : 404, contentType: 'text/html; charset=utf-8', body });
  }
  return exists ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
}

async function settled(page) {
  await page.waitForLoadState('load');
  await page.evaluate(async () => {
    await window.MathJax?.startup?.promise;
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

async function checkLanguage(page, lang, content = lang) {
  await settled(page);
  const actual = await page.evaluate(() => [
    document.documentElement.lang, document.documentElement.dataset.uiLanguage,
    document.querySelector('#siteLanguage').value, document.querySelector('.site-nav-brand').pathname
  ]);
  assert.deepEqual(actual, [content, lang, lang, lang === 'en' ? '/' : '/zh/'], page.url());
}

async function choose(page, lang, expected, content = lang) {
  const select = page.locator('#siteLanguage');
  if (!await select.isVisible()) await page.click('#siteNavToggle');
  await select.selectOption(lang);
  await page.waitForURL(url => url.pathname === new URL(expected, origin).pathname);
  await checkLanguage(page, lang, content);
  assert.equal(page.url(), origin + expected);
}

async function lastSection(page) {
  const params = '?mode=review&topic=A%20B&topic=C';
  for (const [route, hash, viewport] of [
    ['/alevel/as-chemistry/atomic-structure/', '#sources', desktop],
    ['/igcse/physics/', '#unit-3-waves', mobile]
  ]) {
    await page.setViewportSize(viewport);
    const start = route + params + hash;
    await page.goto(origin + start);
    await checkLanguage(page, 'en');
    await choose(page, 'zh-CN', '/zh' + start);
    const top = await page.locator(hash).evaluate(el => el.getBoundingClientRect().top);
    assert(top >= 0 && top < viewport.height, hash + ' translated heading should be visible');
    await page.goBack();
    await checkLanguage(page, 'en');
    assert.equal(page.url(), origin + start);
    await page.goForward();
    await checkLanguage(page, 'zh-CN');
    assert.equal(page.url(), origin + '/zh' + start);
    await choose(page, 'en', start);
  }
}

async function otherEdition(page) {
  await page.goto(origin + '/zh' + stats + '?subject=S2#reference-notes');
  await checkLanguage(page, 'zh-CN');
  const link = page.locator('main a[href$="#legacy-reference"]');
  assert.equal(await link.evaluate(el => el.pathname), stats);
  await link.click();
  await checkLanguage(page, 'en');
  assert.equal(page.url(), origin + stats + '#legacy-reference');
  assert(await page.locator('#legacy-reference').isVisible());
  await page.goBack();
  await checkLanguage(page, 'zh-CN');
  await choose(page, 'en', stats + '?subject=S2#reference-notes');
}

async function timetable(page) {
  await page.goto(origin + '/timetable/?from=revision#PH03');
  await checkLanguage(page, 'en');
  const units = () => page.evaluate(() => ['paperpickQuestions', 'paperpickDaily'].map(id =>
    new URL(document.getElementById(id).href).searchParams.get('unit')));
  assert.deepEqual(await units(), ['U3', 'U3']);
  await page.goto(origin + '/timetable/?from=revision#PH04');
  await page.waitForFunction(() => document.querySelector('#modalExamCode').textContent === 'PH04');
  assert.deepEqual(await units(), ['U4', 'U4']);
  await page.keyboard.press('Control+k');
  await page.fill('#search-input', 'localtest');
  await page.locator('#search-results a').first().waitFor();
  await page.click('#search-close');
  assert(await page.isVisible('#paperpickQuestions'));
  assert.deepEqual(await units(), ['U4', 'U4'], 'Refreshing UI must keep the selected paper');
}

async function preferenceHistory(page) {
  const guide = '/alevel/fx-cg50/?from=revision';
  await page.goto(origin + guide);
  await checkLanguage(page, 'zh-CN');
  await page.click('.site-nav-brand');
  await checkLanguage(page, 'zh-CN');
  await choose(page, 'en', '/');
  await page.goBack();
  await checkLanguage(page, 'zh-CN');
  await page.goBack();
  assert.equal(page.url(), origin + guide);
  await checkLanguage(page, 'en', 'zh-CN');
  await choose(page, 'zh-CN', guide);
  assert.equal(await page.evaluate(() => localStorage.getItem('site-language')), 'zh-CN');
}

async function recovery(page) {
  await page.setViewportSize(mobile);
  assert.equal((await page.goto(origin + missing)).status(), 404);
  await checkLanguage(page, 'zh-CN');
  assert.equal(await page.evaluate(() => localStorage.getItem('site-language')), null);
  const search = page.locator('main [data-open-search]');
  assert.equal(await search.innerText(), '搜索');
  assert.equal(await search.getAttribute('aria-label'), '搜索');
  assert.equal(await page.locator('main h1').innerText(), '找不到这个页面');
  assert.deepEqual(await page.locator('.error-page-hint a').evaluateAll(links => links.map(a => a.pathname)),
    ['/zh/alevel/', '/zh/igcse/']);
  assert.equal(await page.locator('#siteLanguageScope').count(), 0);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await search.click();
  await page.locator('#siteSearchDialog[open]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#siteSearchDialog[open]').waitFor({ state: 'hidden' });
  await page.locator('.error-page-btn-primary').click();
  await checkLanguage(page, 'zh-CN');
  await choose(page, 'en', '/');
  await page.goBack();
  await checkLanguage(page, 'zh-CN');
  await page.goBack();
  await checkLanguage(page, 'en');
  assert.equal(page.url(), origin + missing);
  assert.equal(await page.locator('main h1').innerText(), 'Page not found');
  assert.equal(await search.innerText(), 'Search');
  await choose(page, 'zh-CN', missing);
  await page.reload();
  await checkLanguage(page, 'zh-CN');
}

async function noScript(page) {
  assert.equal((await page.goto(origin + missing)).status(), 404);
  assert(!await page.isVisible('main [data-open-search]'), 'No inert Search control without scripts');
  for (const url of ['/', '/alevel/', '/igcse/']) {
    assert(await page.isVisible('main a[href="' + url + '"]'), 'Missing recovery route ' + url);
  }
}

async function blockedStorage(page) {
  await page.addInitScript(() => {
    for (const key of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, key, { get() { throw new Error('Blocked storage'); } });
    }
  });
  await page.goto(origin + missing);
  await checkLanguage(page, 'zh-CN');
  await choose(page, 'en', missing);
  const route = '/alevel/a2-physics/?review=1#course-reference';
  await page.goto(origin + route);
  await checkLanguage(page, 'en');
  await choose(page, 'zh-CN', '/zh' + route);
}

(async () => {
  checkPairs();
  const browser = await chromium.launch({ headless: true, args: [
    '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'
  ] });
  try {
    for (const test of [lastSection, otherEdition, timetable, preferenceHistory, recovery, noScript, blockedStorage]) {
      const context = await browser.newContext({
        viewport: desktop, serviceWorkers: 'block', reducedMotion: 'reduce', javaScriptEnabled: test !== noScript
      });
      await context.route('**/*', localFiles);
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      try {
        await test(page);
        assert.deepEqual(errors, []);
        console.log('PASS', test.name);
      } catch (err) {
        console.error('FAIL', test.name, err.message, errors);
        process.exitCode = 1;
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
