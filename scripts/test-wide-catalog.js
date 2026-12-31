// Run after building the site. Pass --site-dir=PATH to check a separate build.
// Intercept every request, including when page JavaScript is disabled.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const site = path.resolve(__dirname, '..', process.argv.find(s => s.startsWith('--site-dir='))?.slice(11) || '_site');
const origin = 'http://127.0.0.1:49913';

async function offline(route) {
  const req = route.request();
  const url = new URL(req.url());
  if (url.origin !== origin || req.method() !== 'GET') return route.abort();
  if (url.pathname.includes('/api/')) return route.fulfill({json:{}});
  const file = path.resolve(site, decodeURIComponent(url.pathname.slice(1)) + (url.pathname.endsWith('/') ? 'index.html' : ''));
  if (!file.startsWith(site + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
  if (req.resourceType() === 'document') {
    const body = fs.readFileSync(file, 'utf8').replace(/<link[^>]+(?:preconnect|dns-prefetch)[^>]*>/gi, '');
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body });
  }
  return route.fulfill({path:file});
}

const topics = require('../_data/exam_topics.json');
const cards = require('../_data/paperpick_practice.json');

async function checkCatalog(page, root, section, enabled) {
  const lang = root === '/' ? 'en' : 'zh';
  const url = origin + root + section + '/';
  await page.goto(url);
  const questions = section === 'questions';
  if (questions) assert.equal(await page.locator('#question-filter').isVisible(), enabled);
  const links = await page.locator('main a').evaluateAll(anchors => anchors.map(a => ({
    href: a.getAttribute('href'), text: a.innerText, label: a.getAttribute('aria-label'),
    code: a.closest('article')?.querySelector('.study-meta')?.firstChild.textContent.trim()
  })));
  const papers = links.filter(a => a.href?.startsWith('https://paperpick.app/'));
  assert.ok(papers.length, url);
  for (const a of papers) {
    const target = new URL(a.href);
    const params = target.searchParams;
    const topic = topics.find(t => t.id === params.get('lesson_topic'));
    assert.ok(topic, a.href);
    assert.equal(cards[topic.id].code, a.code);
    assert.equal(target.pathname, '/' + topic.course + '/');
    assert.equal(params.get('lesson_lang'), lang);
    assert.equal(params.get('view'), 'questions');
    for (const key of ['unit', 'units']) assert.equal(params.get(key), topic.unit);
    assert.equal(params.get('chapters'), topic.chapters?.join(',') || topic.chapter);
    assert.ok(a.label.includes(a.code) && a.text.includes('PaperPick'), a.href);
  }
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 704 });
    await page.evaluate(() => {
      const anchors = document.querySelectorAll('main a');
      anchors[anchors.length - 1].focus();
      window.scrollTo(0, document.body.scrollHeight);
    });
    // A row-level scroll margin does not protect the keyboard targets inside it.
    for (let i = 0; i < 28; i++) {
      await page.keyboard.press('Shift+Tab');
      const hidden = await page.evaluate(() => {
        const el = document.activeElement;
        const nav = document.querySelector('.site-nav').getBoundingClientRect();
        const r = el.getBoundingClientRect();
        if (!el.closest('main')) return 'focus left the catalog';
        if (r.bottom <= nav.bottom || r.top >= innerHeight) return el.innerText.trim();
        return null;
      });
      assert.equal(hidden, null, url + ' at ' + width + 'px, JS=' + enabled + ', hidden focus: ' + hidden);
    }
  }
  assert.match(await page.locator('main header').innerText(), lang === 'zh' ? /跨章.*登录/ : /other chapters.*account/s);
}

(async () => {
  const browser = await chromium.launch({ args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'] });
  try {
    for (const enabled of [true, false]) {
      const ctx = await browser.newContext({ javaScriptEnabled: enabled, serviceWorkers: 'block', reducedMotion: 'reduce' });
      await ctx.route('**/*', offline);
      const page = await ctx.newPage();
      for (const root of ['/', '/zh/']) {
        for (const section of ['questions', 'revision']) await checkCatalog(page, root, section, enabled);
      }
      await ctx.close();
    }
    console.log('PASS bilingual catalog keyboard navigation and PaperPick routes, with and without JS.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
