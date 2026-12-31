// Run after Jekyll. Add --browser for a single offline Playwright page.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const siteArg = process.argv.find(arg => arg.startsWith('--site-dir='));
const site = path.resolve(__dirname, '..', siteArg?.slice('--site-dir='.length) || '_site');
const read = route => fs.readFileSync(path.join(site, route, 'index.html'), 'utf8');
const base = '/admissions/tmua-esat/';
const routes = [...read(base).matchAll(/class="tmua-chapter-card" href="([^"]+)"/g)].map(m => m[1]);
assert.equal(new Set(routes).size, 22);
const counts = { example: 0, exercise: 0 };
for (const route of routes) {
  const html = read(route);
  const problems = JSON.parse(html.match(/const PROBLEMS = (.*);/)[1]);
  for (const mode of ['full', 'concise']) {
    const section = html.split('class="ver-' + mode + '">')[1].split('</section>')[0];
    const ids = [...section.matchAll(/data-pid="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(ids.sort(), Object.keys(problems).sort(), route + mode);
  }
  for (const p of Object.values(problems)) {
    assert(p.question && p.solution && p.answer && Object.hasOwn(counts, p.kind), p.id);
    counts[p.kind]++;
  }
}
assert(counts.example && counts.exercise);
const article = route => read(route).match(/<article id="original-text" lang="zh-CN">[\s\S]*?<\/article>/)?.[0];
const original = article('/study-methods/');
assert(original && original.includes('id="original-96"'));
assert.equal(article('/zh/study-methods/'), original);
console.log('Both modes expose every problem in 22 chapters.', counts, 'Both study routes retain the Chinese article.');

async function checkBrowser() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: true, args: ['--disable-background-networking'] });
  try {
    const origin = 'http://127.0.0.1';
    const context = await browser.newContext({
      viewport: { width: 1600, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block'
    });
    let nativeOnly = false;
    // Serve the built files directly. No server, CDN or API is contacted.
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
      if (nativeOnly && url.pathname.startsWith('/assets/vendor/mathjax/')) return route.abort();
      if (!/^\/(?:assets\/|admissions\/tmua-esat\/|(?:zh\/)?study-methods\/)/.test(url.pathname)) {
        return route.fulfill({ json: {} });
      }
      const file = path.resolve(site, '.' + decodeURIComponent(url.pathname), url.pathname.endsWith('/') ? 'index.html' : '');
      if (!file.startsWith(site + path.sep) || !fs.existsSync(file)) return route.abort();
      return route.fulfill({ path: file });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    page.setDefaultNavigationTimeout(25000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => {
      if (msg.type() === 'error' && msg.text().includes('Notes MathJax rendering failed')) errors.push(msg.text());
    });
    const go = slug => page.goto(origin + base + slug);
    const atTarget = () => page.waitForFunction(() => {
      const target = document.getElementById(location.hash.slice(1));
      if (!target?.getClientRects().length) return false;
      const top = target.getBoundingClientRect().top;
      return top > 0 && top < innerHeight;
    });

    await page.goto(origin + '/study-methods/#original-96');
    await atTarget();
    await page.selectOption('#siteLanguage', 'zh-CN');
    await page.waitForURL(origin + '/zh/study-methods/#original-96');
    await atTarget();
    assert(await page.locator('#original-text .table-wrapper table').isVisible());

    await page.setViewportSize({ width: 340, height: 780 });
    await go('m1_units/');
    const opener = page.locator('.ver-full [data-pid="m1-001"]');
    const dialog = page.locator('#panel[open]');
    await opener.press('Enter');
    await dialog.waitFor();
    const disclosures = dialog.locator('details');
    assert.equal(await disclosures.count(), 2);
    assert.equal(await dialog.locator('details[open]').count(), 0);
    assert.doesNotMatch(await dialog.innerText(), /立方米/);
    await disclosures.last().locator('summary').press('Space');
    await disclosures.last().locator('mjx-container').first().waitFor();
    assert.match(await dialog.innerText(), /立方米/);
    assert(!await disclosures.first().locator('.pcontent').isVisible());
    await disclosures.first().locator('summary').press('Enter');
    assert(await disclosures.first().locator('.pcontent').isVisible());
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert(await opener.evaluate(el => document.activeElement === el));
    await opener.press('Enter');
    await dialog.waitFor();
    assert.equal(await dialog.locator('details[open]').count(), 0, 'Retry starts without feedback');
    await page.keyboard.press('Escape');

    await page.evaluate(() => localStorage.setItem('tmua-mode', 'concise'));
    await go('m2_number/?from=notes#notes-heading-35');
    await atTarget();
    assert(await page.locator('.ver-full #notes-heading-35').isVisible());
    assert.equal(await page.evaluate(() => localStorage.getItem('tmua-mode')), 'concise');
    const hash = await page.locator('.ver-concise h3').nth(5).getAttribute('id');
    await page.evaluate(id => { location.hash = id; }, hash);
    await atTarget();
    assert(await page.locator('.ver-concise').isVisible());
    assert.equal(await page.locator('#toc [href="#' + hash + '"]').count(), 1);
    await page.locator('#mode-toggle').click();
    assert.equal(page.url(), origin + base + 'm2_number/?from=notes');
    await page.reload();
    assert(await page.locator('.ver-full').isVisible());

    const example = page.locator('.ver-full [data-pid="m2-002"]');
    await example.press('Enter');
    const zoom = dialog.locator('.image-zoom-trigger').first();
    await zoom.waitFor();
    assert.equal(await dialog.locator('details').count(), 0, 'Examples remain continuous');
    assert(await dialog.locator('.pl-a').isVisible());
    await zoom.press('Enter');
    // The shared viewer owns zoom, including dynamically opened figures.
    const zoomControl = page.locator('#imageModalZoom:enabled');
    await zoomControl.press('Enter');
    assert.equal(await zoomControl.getAttribute('aria-pressed'), 'true');
    const pane = page.locator('.image-modal-content');
    await pane.press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('.image-modal-content').scrollLeft > 0);
    await zoomControl.press('Enter');
    assert.equal(await zoomControl.getAttribute('aria-pressed'), 'false');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#panel[open] .image-zoom-trigger:focus');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#panel[open]', { state: 'detached' });

    await page.setViewportSize({ width: 1600, height: 900 });
    await go('mm4_trig/');
    const toc = page.locator('#toc .toc-content');
    assert.match(await toc.innerText(), /½ab/);
    assert.match(await toc.innerText(), /tanθ=sinθ\/cosθ/);
    assert.doesNotMatch(await toc.evaluate(el => el.outerHTML), /12absinC/);
    await go('mm5_exp_log/');
    for (const mode of ['full', 'concise']) {
      if (mode === 'concise') await page.locator('#mode-toggle').click();
      assert.match(await toc.innerText(), /a\^x/);
    }
    await page.locator('#mode-toggle').click();
    await go('mm7_integration/');
    assert.match(await toc.innerText(), /dy\/dx/);
    await page.locator('.ver-full [data-pid="mm7-006"]').press('Enter');
    await dialog.waitFor();
    assert(!await dialog.evaluate(el => el.matches(':modal')));
    await disclosures.first().locator('summary').press('Enter');
    await disclosures.first().locator('mjx-container').first().waitFor();
    await page.setViewportSize({ width: 340, height: 780 });
    await page.waitForSelector('#panel:modal');
    assert(await disclosures.first().locator('.pcontent').isVisible());
    await page.keyboard.press('Escape');

    nativeOnly = true;
    await go('m2_number/');
    await page.waitForSelector('#mathjax-load-status');
    const canScroll = root => root.evaluate(el => {
      const long = [...el.querySelectorAll('.notes-inline-math')].filter(n => n.scrollWidth > n.clientWidth + 10);
      return long.length > 0 && long.every(n => {
        n.scrollLeft = n.scrollWidth;
        return n.scrollLeft > 0 && n.querySelector('math').getBoundingClientRect().right <= n.getBoundingClientRect().right + 2;
      });
    });
    assert(await canScroll(page.locator('.ver-full')), 'Long native expressions can be read to the end');
    await example.press('Enter');
    await dialog.waitFor();
    assert(await canScroll(dialog), 'The native fallback covers dynamically inserted formulas');
    assert.deepEqual(errors, []);
    console.log('Passed offline Chromium checks for study routes, practice, zoom, fragments, TOC and native math.');
  } finally {
    await browser.close();
  }
}

if (process.argv.includes('--browser')) checkBrowser().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
