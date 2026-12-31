// Run from the repository root after a build. Optional --overlay=DIR substitutes two CSS files only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const option = name => process.argv.find(v => v.startsWith('--' + name + '='))?.slice(name.length + 3);
const site = path.resolve(option('site-dir') || '_site');
const overlay = option('overlay');
const out = option('pdf-dir');
const origin = 'http://127.0.0.1';

async function serve(route) {
  const req = route.request();
  const url = new URL(req.url());
  if (url.origin !== origin || req.method() !== 'GET' || url.pathname.startsWith('/api/')) return route.abort();
  const name = decodeURIComponent(url.pathname.slice(1)) + (url.pathname.endsWith('/') ? 'index.html' : '');
  const root = overlay && /^assets\/css\/(style|variables)\.css$/.test(name) ? path.resolve(overlay) : site;
  const file = path.resolve(root, name);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404 });
  return route.fulfill({ path: file });
}

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--disable-background-networking'] });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 680, height: 660 } });
    await context.route('**/*', serve);
    await context.routeWebSocket('**/*', socket => socket.close());
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const failures = [];
    const check = (ok, message) => { if (!ok) failures.push(message); };
    const open = async url => {
      await page.emulateMedia({ media: 'screen' });
      assert.equal((await page.goto(origin + url)).status(), 200);
      await page.evaluate(async () => {
        await window.MathJax?.startup?.promise;
        await document.fonts.ready;
      });
    };
    const print = async name => {
      await page.emulateMedia({ media: 'print' });
      assert.equal(await page.locator('.site-nav:visible,#toc:visible,.scroll-progress:visible').count(), 0);
      assert(await page.locator(name === 'home' ? '.study-kicker' : '.subject-page-title').first().isVisible());
      if (out) {
        fs.mkdirSync(out, { recursive: true });
        const pdf = await page.pdf({ path: path.join(out, name + '.pdf'), format: 'A4',
          margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' } });
        assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
      }
    };

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open('/privacy/');
    const scroll = y => page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), y);
    await scroll(140);
    await page.waitForFunction(() => document.querySelector('.scroll-progress-bar')?.getBoundingClientRect().width > 0);
    const bar = page.locator('.scroll-progress');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await scroll(360);
    await page.waitForFunction(() => getComputedStyle(document.documentElement).scrollBehavior === 'auto');
    check(!await bar.isVisible(), 'Live reduced-motion change leaves the moving progress bar visible');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    assert(await bar.isVisible());
    await page.emulateMedia({ reducedMotion: 'reduce' });

    for (const [url, selector, name] of [
      ['/admissions/tmua-esat/m2_number/', '.tag-eg, .tag-ex', 'tmua'],
      ['/', '.study-kicker, .study-meta', 'home']
    ]) {
      await open(url);
      await page.evaluate(() => { document.documentElement.dataset.bsTheme = 'dark'; });
      await print(name);
      const colors = await page.locator(selector).evaluateAll(items =>
        items.filter(el => el.getClientRects().length).map(el => getComputedStyle(el).color));
      assert(colors.length > 0);
      check(colors.every(color => {
        const [r, g, b] = color.match(/\d+/g).slice(0, 3).map(n => {
          const v = Number(n) / 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 4.5;
      }), name + ' pale print labels: ' + [...new Set(colors)].join(', '));
    }

    await open('/alevel/a2-chemistry/acids-bases-and-buffers/');
    const answer = page.locator('details').filter({ has: page.locator('summary', { hasText: 'Solution and self-check' }) }).first();
    const text = answer.locator('p').last();
    await print('closed');
    assert(!await text.isVisible());
    await page.emulateMedia({ media: 'screen' });
    await answer.locator('summary').first().press('Enter');
    await print('open');
    assert(await text.isVisible());
    assert(await page.locator('table.wide-table').first().evaluate(t => t.scrollWidth <= t.clientWidth + 1));
    assert.deepEqual(failures, []);
    console.log('PASS print labels, live motion preference, folded and opened solutions, table width and navigation');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
