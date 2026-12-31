// Headless, local files only. Use --site-dir=PATH for a separate Jekyll build.
// --source-assets overlays just the navigation assets on that build for local iteration.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const site = path.resolve(root, process.argv.find(arg => arg.startsWith('--site-dir='))?.slice(11) || '_site');
const overlay = process.argv.includes('--source-assets');
const origin = 'http://academic.test';
const biology = '/alevel/a2-biology/';
const methods = '/alevel/a2-mathematics/numerical-methods/';
const desktop = { width: 1360, height: 800 };
const mobile = { width: 390, height: 844 };
const read = file => fs.readFileSync(file, 'utf8');

async function localFiles(route) {
  const url = new URL(route.request().url());
  if (url.origin !== origin) return route.abort();
  const name = decodeURIComponent(url.pathname.slice(1)) + (url.pathname.endsWith('/') ? 'index.html' : '');
  const file = path.resolve(site, name);
  if (!file.startsWith(site + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 });
  if (overlay && name.endsWith('.html')) {
    const script = read(path.resolve(root, '_includes/nav.html')).match(/<script>[\s\S]*?<\/script>/)[0];
    const body = read(file).replace(/<script>\s*\(function\(\) \{\s*var toggle = document\.getElementById\('siteNavToggle'\);[\s\S]*?<\/script>/, () => script);
    return route.fulfill({ body, contentType: 'text/html; charset=utf-8' });
  }
  if (overlay && name === 'assets/js/site-language.js') {
    const config = read(file).match(/const config = (\{[\s\S]*?\n\})\s*;/)[1];
    const body = read(path.resolve(root, name)).replace(/^---[\s\S]*?\n---\r?\n/, '')
      .replace('{% include site-language-data.json %}', () => config);
    return route.fulfill({ body, contentType: 'application/javascript; charset=utf-8' });
  }
  const edited = /^assets\/(css\/(style|subject|reading|variables)\.css|js\/(interactive_effects|toc_generator)\.js)$/.test(name);
  return route.fulfill({ path: overlay && edited ? path.resolve(root, name) : file });
}

async function open(page, pathname, viewport) {
  await page.setViewportSize(viewport);
  await page.goto(origin + pathname);
  await page.waitForFunction(() => document.querySelector('[data-toc-link]'));
  await page.evaluate(async () => {
    await window.MathJax?.startup?.promise;
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

async function shortMenu(page) {
  for (const [width, height, font] of [[844, 390, 18], [667, 375, 18], [667, 375, 27]]) {
    await open(page, biology, { width, height });
    await page.evaluate(size => { document.documentElement.style.fontSize = size + 'px'; }, font);
    const toggle = page.locator('#siteNavToggle');
    const panel = page.locator('#siteNavLinks');
    await toggle.tap();
    const box = await panel.evaluate(menu => {
      const nav = document.querySelector('.site-nav').getBoundingClientRect();
      const { top, bottom } = menu.getBoundingClientRect();
      return { top, bottom, nav: nav.bottom, scrollable: menu.scrollHeight > menu.clientHeight,
        overflow: getComputedStyle(menu).overflowY };
    });
    assert(Math.abs(box.top - box.nav) <= 2 && box.bottom <= height + 1 && box.scrollable &&
      ['auto', 'scroll'].includes(box.overflow), width + 'x' + height + ' menu ' + JSON.stringify(box));
    assert.equal(await panel.evaluate(menu => menu.scrollTop), 0);
    for (const item of await panel.locator('a:visible, select:visible, button:visible').all()) {
      await page.keyboard.press('Tab');
      assert(await item.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return el === document.activeElement && rect.top >= document.querySelector('.site-nav').offsetHeight - 2 &&
          rect.bottom <= innerHeight + 1;
      }), 'Tab must reveal ' + (await item.getAttribute('id') || await item.textContent()));
    }
    assert(await panel.evaluate(menu => menu.scrollTop > 0 && window.scrollY === 0));
    await page.keyboard.press('Escape');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert(await toggle.evaluate(el => el === document.activeElement));
    await toggle.tap();
    const theme = page.locator('#navThemeBtn');
    const before = await theme.getAttribute('aria-pressed');
    await theme.tap();
    assert.notEqual(await theme.getAttribute('aria-pressed'), before);
    await page.locator('#navThemeBtn').focus();
    await page.keyboard.press('Tab');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false', 'Tab out closes menu');
    assert(await panel.isHidden());
    assert(await page.evaluate(() => !document.activeElement.closest('.site-nav') &&
      document.activeElement.getBoundingClientRect().top >= document.querySelector('.site-nav').offsetHeight - 1));
  }
}

async function checkDestination(page, id) {
  const state = await page.evaluate(id => {
    const heading = document.getElementById(id);
    const rect = heading.getBoundingClientRect();
    const nav = document.querySelector('.site-nav').getBoundingClientRect();
    return {
      open: !heading.closest('details:not([open]), [hidden], [inert]'),
      visible: rect.height > 0 && rect.top >= nav.bottom - 1 && rect.top < innerHeight &&
        heading.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + 3)),
      focused: document.activeElement === heading,
      hash: decodeURIComponent(location.hash.slice(1)),
      current: document.querySelector('[data-toc-link][aria-current="location"]')?.hash
    };
  }, id);
  assert.deepEqual(state, { open: true, visible: true, focused: true, hash: id, current: '#' + id },
    page.url() + ' ' + JSON.stringify(state));
}

async function disclosures(page) {
  const pages = [
    [biology, 3], ['/zh' + biology, 3],
    ['/alevel/a2-chemistry/', 4], ['/zh/alevel/a2-chemistry/', 4], ['/alevel/as-chemistry/', 23]
  ];
  for (const [route, count] of pages) {
    await open(page, route, desktop);
    const ids = await page.locator('#content-container').evaluate(content =>
      [...content.querySelectorAll(content.dataset.tocHeadings)].filter(h => h.closest('details')).map(h => h.id));
    assert.equal(ids.length, count, route + ' audited headings');
    for (const [viewport, mode] of [[desktop, 'click'], [mobile, 'Enter']]) {
      await page.setViewportSize(viewport);
      for (const id of ids) {
        await page.evaluate(() => {
          for (const item of document.querySelectorAll('#content-container details[open]')) item.open = false;
        });
        if (viewport === mobile) await page.locator('#tocToggle').tap();
        const link = page.locator('[data-toc-link][href="#' + id + '"]');
        while (!(await link.isVisible())) {
          const parent = page.locator('li.collapsed:visible').filter({ has: link }).first();
          await parent.locator(':scope > .toc-row > .toc-collapse').click();
        }
        if (mode === 'click') await link.click();
        else await link.press('Enter');
        await checkDestination(page, id);
      }
    }
    // One fresh load per page, then real fragment navigations for the other IDs.
    await open(page, route + '?deep=1#' + ids.at(-1), mobile);
    await checkDestination(page, ids.at(-1));
    for (const id of ids.slice(0, -1)) {
      await page.evaluate(async id => {
        for (const item of document.querySelectorAll('#content-container details[open]')) item.open = false;
        const changed = new Promise(resolve => window.addEventListener('hashchange', resolve, { once: true }));
        location.hash = id;
        await changed;
        // The shared MathJax fragment handler aligns the archive two frames later.
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }, id);
      await checkDestination(page, id);
    }
  }
}

async function nestedDetails(page) {
  await open(page, biology, desktop);
  await page.evaluate(() => {
    document.getElementById('content-container').insertAdjacentHTML('beforeend',
      '<details><summary>Appendix</summary><details><summary>Notes</summary><h2 id="nested">Nested</h2></details>' +
      '<details><summary>Solution and check</summary><h2 id="answer">Answer</h2></details></details>' +
      '<details><summary>提示</summary><h2 id="hint">Hint</h2></details><p style="height:100vh"></p>');
    window.generateTOC();
  });
  assert.equal(await page.locator('[data-toc-link][href="#answer"], [data-toc-link][href="#hint"]').count(), 0);
  await page.locator('[data-toc-link][href="#nested"]').click();
  await checkDestination(page, 'nested');
  assert(await page.locator('#answer, #hint').evaluateAll(items => items.every(h => h.closest('details:not([open])'))));
}

async function lessonControls(page) {
  for (const prefix of ['', '/zh']) {
    for (const route of [methods, '/alevel/as-chemistry/atomic-structure/']) {
      await open(page, prefix + route, desktop);
      for (const [width, size, theme] of [[1360, 18, 'light'], [390, 18, 'dark'], [320, 27, 'light']]) {
        await page.setViewportSize({ width, height: 844 });
        await page.evaluate(([theme, size]) => {
          document.documentElement.dataset.bsTheme = theme;
          document.documentElement.style.fontSize = size + 'px';
        }, [theme, size]);
        const controls = page.locator('.lesson-check > details').first();
        const summary = controls.locator(':scope > summary');
        const state = await controls.evaluate(el => {
          const outer = getComputedStyle(el);
          const inner = getComputedStyle(el.querySelector('summary'));
          const child = document.querySelector('.worked-example > :is(h3,h4):first-child');
          const section = document.querySelector('#staircase-and-cobweb-diagrams') || document.querySelector('#content-container h2');
          return [outer.borderTopWidth, outer.paddingTop, inner.borderTopWidth, parseFloat(inner.height) >= 44,
            el.getBoundingClientRect().right <= innerWidth,
            !child || parseFloat(getComputedStyle(child).fontSize) < parseFloat(getComputedStyle(section).fontSize)];
        });
        assert.deepEqual(state, ['0px', '0px', '1px', true, true, true], route + ' ' + JSON.stringify(state));
        if (width === 390 && route === methods) {
          assert(await controls.evaluate(el => Math.abs(el.getBoundingClientRect().top -
            el.nextElementSibling.getBoundingClientRect().top) < 1), 'Closed controls share a line at phone width');
        }
        await summary.focus();
        await page.keyboard.press('Enter');
        assert(await controls.evaluate(el => el.open && el.offsetWidth >= el.parentElement.clientWidth * 0.7 &&
          getComputedStyle(document.activeElement).outlineStyle !== 'none'));
        await page.keyboard.press('Enter');
      }
    }
  }
  await open(page, biology, desktop);
  assert.equal(await page.locator('#content-container details').first().evaluate(el => getComputedStyle(el).borderTopWidth), '1px');
}

async function language(page) {
  for (const [from, to, lang] of [['', '/zh', 'zh-CN'], ['/zh', '', 'en']]) {
    const start = from + methods + '?paper=MA03#locating-roots';
    await open(page, start, desktop);
    await page.locator('#numerical-integration').evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
    assert.equal(page.url(), origin + start, 'Reading must not rewrite history');
    await page.selectOption('#siteLanguage', lang);
    await page.waitForURL(url => url.pathname === to + methods);
    assert.equal(page.url(), origin + to + methods + '?paper=MA03#numerical-integration');
    await page.waitForFunction(() => {
      const top = document.getElementById('numerical-integration').getBoundingClientRect().top;
      return top > 0 && top < innerHeight;
    });
  }
  // A subtopic present in only one translation falls back to its actual parent.
  await open(page, methods, desktop);
  await page.locator('#the-mid-ordinate-rule').evaluate(el => {
    el.id = 'untranslated-child';
    el.scrollIntoView({ behavior: 'instant' });
  });
  await page.selectOption('#siteLanguage', 'zh-CN');
  await page.waitForURL(url => url.pathname === '/zh' + methods);
  assert.equal(new URL(page.url()).hash, '#numerical-integration');
  await open(page, methods + '?mode=review#q1--locate-a-root', desktop);
  await page.locator('#locating-roots').evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
  await page.selectOption('#siteLanguage', 'zh-CN');
  await page.waitForURL(url => url.pathname === '/zh' + methods);
  assert.equal(page.url(), origin + '/zh' + methods + '?mode=review#q1--locate-a-root');
}

async function escapeFilter(page) {
  await open(page, methods, { width: 320, height: 720 });
  await page.locator('#tocToggle').tap();
  const search = page.locator('#tocSearch');
  await search.fill('root');
  await search.dispatchEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true });
  assert.equal(await search.inputValue(), 'root', 'IME Escape belongs to the candidate list');
  await page.keyboard.press('Escape');
  assert.equal(await search.inputValue(), '');
  assert(await search.evaluate(el => document.activeElement === el && el.closest('#toc.show') !== null));
  await page.keyboard.press('Escape');
  assert(await page.locator('#tocToggle').evaluate(el => document.activeElement === el && el.getAttribute('aria-expanded') === 'false'));
}

async function printStyles(page) {
  await open(page, methods, { width: 680, height: 1010 });
  await page.emulateMedia({ media: 'print' });
  for (const theme of ['light', 'dark']) {
    await page.evaluate(theme => { document.documentElement.dataset.bsTheme = theme; }, theme);
    const title = page.locator('.subject-page-title');
    assert(await title.isVisible(), 'Preserve the only lesson title');
    assert.equal(await page.locator('.site-nav:visible, #toc:visible, .lesson-nav:visible, .back-to-top:visible').count(), 0);
    for (const selector of ['.subject-page-title', '#content-container h2', 'thead th', 'mjx-container[display="true"]']) {
      const item = page.locator(selector).first();
      assert(await item.isVisible(), selector);
      assert(await item.evaluate(el => getComputedStyle(el).color.match(/\d+/g).slice(0, 3).every(n => +n < 100)), selector);
    }
    assert(await page.locator('#content-container').evaluate(el => {
      const pieces = [...el.querySelectorAll('table, img, mjx-container[display="true"]')]
        .filter(item => !item.closest('details:not([open])') && item.getClientRects().length);
      return el.scrollWidth <= el.clientWidth + 1 && pieces.every(item => {
        const box = item.getBoundingClientRect();
        return box.left >= -1 && box.right <= innerWidth + 1 && item.scrollWidth <= item.clientWidth + 2;
      });
    }), 'Keep formulae, images and tables inside the printable column');
    const pdf = await page.pdf({ format: 'A4', margin: { left: '15mm', right: '15mm', top: '15mm', bottom: '15mm' } });
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  }
}

async function progress(page) {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    await page.emulateMedia({ reducedMotion });
    await open(page, methods, desktop);
    await page.locator('#numerical-integration').evaluate(h => h.scrollIntoView({ behavior: 'instant' }));
    await page.waitForFunction(() => parseFloat(document.getElementById('readingProgress').style.width) > 0);
    assert.equal(await page.locator('.scroll-progress').count(), 0, 'No duplicate global progress');
    await page.setViewportSize(mobile);
    await page.locator('#tocToggle').tap();
    await page.waitForFunction(() => document.getElementById('readingProgress').getBoundingClientRect().left >= 0);
    const track = page.locator('.reading-progress-container');
    await page.waitForFunction(() => document.querySelector('.reading-progress-container').getAttribute('aria-valuenow') > 0);
    const position = await track.getAttribute('aria-valuenow');
    assert.equal(await page.locator('#progressText:visible').textContent(), position + '%');
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await track.getAttribute('aria-valuenow'), position, 'Hidden drawer stops tracking scroll');
    await page.locator('#tocToggle').tap();
    assert.equal(await track.getAttribute('aria-valuenow'), '0', 'Reopening refreshes progress');
  }
}

const cases = [
  ['#04 short mobile menu', shortMenu],
  ['#05 collapsed resource headings', disclosures],
  ['#05 nested resources and closed answers', nestedDetails],
  ['#22 lesson controls', lessonControls],
  ['#24 switch reading position', language],
  ['#25 filter Escape', escapeFilter],
  ['#39 print from both themes', printStyles],
  ['#42 single reading progress', progress]
];

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const only = process.argv.find(arg => arg.startsWith('--only='))?.slice(7).split(',');
    for (const [name, run] of cases) {
      if (only && !only.includes(name.slice(1, 3))) continue;
      const page = await browser.newPage({ reducedMotion: 'reduce', hasTouch: true });
      page.setDefaultTimeout(5000);
      await page.route('**/*', localFiles);
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      try {
        await run(page);
        assert.deepEqual(errors, []);
        console.log('PASS', name);
      } catch (err) {
        process.exitCode = 1;
        console.error('FAIL', name, err.message, errors);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
