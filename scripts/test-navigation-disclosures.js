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

// A balanced disclosure tree can still put the next section inside a hidden
// wrapper. Check the actual layout, even for headings below the fold.
async function visibleChemistry(page) {
  for (const prefix of ['', '/zh']) {
    for (const viewport of [desktop, mobile]) {
      const path = prefix + '/alevel/as-chemistry/atomic-structure/';
      await open(page, path, viewport);
      const body = page.locator('#content-container');
      assert.equal(await body.locator('details[open]').count(), 0, path + ' initial answers');
      const headings = await body.locator('h2, h3, h4, h5, h6').evaluateAll(nodes => nodes.map(node => ({
        id: node.id,
        visible: !node.closest('[hidden], [inert], [aria-hidden="true"], details:not([open])') &&
          node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
          node.getBoundingClientRect().height > 0 && node.getBoundingClientRect().width > 0
      })));
      assert.deepEqual(headings.filter(h => !h.visible).map(h => h.id), [], path + ' hidden lesson headings');
      for (const id of ['electron-configurations', 'ionisation-evidence', 'retry', 'sources']) {
        assert(headings.some(h => h.id === id), path + ' missing #' + id);
      }
    }
  }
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

async function zoomedNavigation(page) {
  await open(page, methods, { width: 667, height: 375 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '27px'; });
  await page.locator('#siteNavToggle').tap();
  await page.locator('#navThemeBtn').focus();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.keyboard.press('Escape');
  assert(await page.locator('#siteNavToggle').evaluate(b => b === document.activeElement));
  await page.setViewportSize({ width: 1025, height: 500 });
  await page.waitForFunction(() => !document.querySelector('#siteNavLinks').contains(document.querySelector('#siteLanguage')));
  assert(await page.locator('#siteNavLinks').evaluate(menu => {
    const { left, right } = menu.getBoundingClientRect();
    return [...menu.querySelectorAll('a')].every(a => {
      const box = a.getBoundingClientRect();
      return box.left >= left - 1 && box.right <= right + 1;
    });
  }), 'Enlarged desktop links must not overlap the brand or language control');
  await page.locator('main a[href="#numerical-integration"]').first().click();
  assert(await page.locator('#numerical-integration').evaluate(h =>
    h.getBoundingClientRect().top >= document.querySelector('.site-nav').getBoundingClientRect().bottom),
    'An inline link clears the wrapped sticky navigation');
}

async function shortFilter(page) {
  await open(page, methods, { width: 667, height: 375 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '27px'; });
  await page.locator('#tocToggle').tap();
  const search = page.locator('#tocSearch');
  await search.fill('root');
  assert.equal(await page.locator('#toc [data-toc-link]:has(mark)').count(), 3);
  assert(await page.locator('.toc-content').evaluate(el => el.clientHeight >= 44),
    'A filter with results must leave room for a link');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  if (await page.locator('.toc-collapse:focus').count()) await page.keyboard.press('Tab');
  assert(await page.evaluate(() => {
    const link = document.activeElement;
    const box = link.getBoundingClientRect();
    return link.matches('[data-toc-link]') && link.contains(document.elementFromPoint(box.x + 8, box.y + box.height / 2));
  }), 'The first matching link is reachable and uncovered by keyboard');
  await page.keyboard.press('Enter');
  await checkDestination(page, 'locating-roots');
  await page.setViewportSize({ width: 320, height: 720 });
  await page.locator('#tocToggle').tap();
  await search.fill('no-such-section');
  await page.locator('#tocFilterActions button').focus();
  await page.keyboard.press('Shift+Tab');
  assert(await page.locator('#tocSearchClear').evaluate(b => b === document.activeElement));
  await page.keyboard.press('Enter');
  assert(await search.evaluate(el => el.value === '' && document.activeElement === el));
  assert(await page.locator('.toc-jumps').evaluate(el => el.scrollWidth <= el.clientWidth + 1),
    'Shortcuts wrap within the zoomed drawer');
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
  await page.locator('#nested').evaluate(h => { h.closest('details').open = false; });
  await page.locator('[data-toc-link][href="#nested"]').press('Enter');
  await checkDestination(page, 'nested');
  assert.equal(await page.locator('#answer, #hint').evaluateAll(items =>
    items.filter(h => !h.closest('details:not([open])')).length), 0);
}

async function longOutline(page) {
  await open(page, '/alevel/as-chemistry/#reactions-of-alcohols', desktop);
  await checkDestination(page, 'reactions-of-alcohols');
  await page.waitForFunction(() => {
    const active = document.querySelector('[data-toc-link][aria-current]');
    const box = active.getBoundingClientRect();
    const pane = active.closest('.toc-content').getBoundingClientRect();
    return box.top >= pane.top - 1 && box.bottom <= pane.bottom + 1;
  });
  await page.setViewportSize(mobile);
  await page.waitForFunction(() => document.getElementById('toc').inert);
  await checkDestination(page, 'reactions-of-alcohols');
  await page.locator('#tocToggle').tap();
  assert(await page.locator('[data-toc-link][aria-current]').evaluate(link =>
    link.hash === '#reactions-of-alcohols' && link === document.activeElement &&
    link.getBoundingClientRect().top >= 0 && link.getBoundingClientRect().bottom <= innerHeight));

  // A reader who has already scrolled away must not be returned to the hash.
  await open(page, '/alevel/as-chemistry/#reactions-of-alcohols', desktop);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.setViewportSize(mobile);
  await page.waitForFunction(() => document.getElementById('toc').inert);
  assert.equal(await page.evaluate(() => window.scrollY), 0);
}

async function exerciseFragments(page) {
  for (const [prefix, viewport] of [['', desktop], ['/zh', mobile]]) {
    const path = prefix + '/alevel/as-further-mathematics/linear-combinations/';
    await open(page, path + '#retry-feasibility', viewport);
    for (const id of ['retry-feasibility', 'retry-3']) {
      if (id === 'retry-3') await page.locator('main a[href="#retry-3"]').first().click();
      assert.equal(new URL(page.url()).hash, '#' + id);
      const task = page.locator('.lesson-check#' + id);
      const state = await task.evaluate(el => {
        const nav = document.querySelector('.site-nav').getBoundingClientRect();
        const start = el.firstElementChild.getBoundingClientRect();
        return { uncovered: start.top >= nav.bottom && start.top < innerHeight, open: !!el.querySelector('details[open]') };
      });
      assert.deepEqual(state, { uncovered: true, open: false }, path + '#' + id + ' first line must clear the sticky navigation');
    }
  }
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
  const resource = page.locator('#content-container details').first();
  for (const theme of ['light', 'dark']) {
    await page.evaluate(theme => { document.documentElement.dataset.bsTheme = theme; }, theme);
    assert.equal(await resource.evaluate(el => getComputedStyle(el).borderTopWidth), '1px');
    await resource.locator('summary').press('Space');
    assert(await resource.evaluate(el => el.open));
    await page.keyboard.press('Space');
    assert(await resource.evaluate(el => !el.open));
  }
}

async function zoomedReading(page) {
  await open(page, methods + '?paper=MA03', desktop);
  await page.locator('[data-toc-link][href="#locating-roots"]').click();
  await page.locator('#numerical-integration').evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
  await page.waitForFunction(() => document.querySelector('[data-toc-link][aria-current]')?.hash === '#numerical-integration');
  assert.equal(new URL(page.url()).hash, '#locating-roots');
  await page.setViewportSize(mobile);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '36px';
    document.getElementById('numerical-integration').scrollIntoView({ behavior: 'instant' });
  });
  await page.locator('#siteNavToggle').tap();
  await page.selectOption('#siteLanguage', 'zh-CN');
  await page.waitForURL(url => url.pathname === '/zh' + methods);
  assert.equal(page.url(), origin + '/zh' + methods + '?paper=MA03#numerical-integration');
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
  await page.emulateMedia({ media: 'screen' });
  await open(page, biology, mobile);
  await page.locator('#tocToggle').tap();
  await page.emulateMedia({ media: 'print' });
  assert(await page.locator('.subject-page-title').isVisible());
  assert.equal(await page.locator('#toc:visible, #siteNavLinks:visible, #tocToggle:visible').count(), 0);
  assert(await page.evaluate(() => getComputedStyle(document.body).overflowY !== 'hidden' &&
    getComputedStyle(document.body, '::after').display === 'none'), 'An open drawer must not obscure print');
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

async function ordinaryPage(page) {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    await page.emulateMedia({ reducedMotion });
    await page.setViewportSize(mobile);
    await page.goto(origin + '/privacy/');
    assert.equal(await page.locator('#toc, #readingProgress').count(), 0);
    assert.equal(await page.locator('.scroll-progress').count(), reducedMotion === 'reduce' ? 0 : 1);
    if (reducedMotion === 'reduce') continue;
    await page.evaluate(() => window.scrollTo({ top: 480, behavior: 'instant' }));
    await page.waitForFunction(() => {
      const bar = document.querySelector('.scroll-progress-bar').getBoundingClientRect();
      return bar.width > 0 && bar.top >= document.querySelector('.site-nav').getBoundingClientRect().bottom - 1;
    });
    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.locator('.scroll-progress:visible, .site-nav:visible, .back-to-top:visible').count(), 0);
    assert(await page.locator('main h1').first().isVisible());
    await page.emulateMedia({ media: 'screen' });
  }
}

async function outlineFallback(page) {
  for (const viewport of [desktop, { width: 320, height: 660 }]) {
    await page.setViewportSize(viewport);
    await page.goto(origin + methods);
    assert.equal(await page.locator('#tocToggle:visible, #toc:visible, #tocSearch:visible').count(), 0,
      'Do not show an empty outline, a dead toggle or progress without its script');
    assert(await page.locator('.lesson-home').isVisible());
    assert(await page.locator('#content-container h2').first().isVisible());
    if (viewport === desktop && await page.evaluate(() => matchMedia('(scripting: none)').matches)) {
      const title = await page.locator('.subject-page-title').boundingBox();
      const content = await page.locator('#content-container').boundingBox();
      assert(Math.abs(title.x - content.x) < 2 && content.width <= 800,
        'Without a sidebar the lesson and heading share one reading column');
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  }
}

async function unavailableOutline(page) {
  await page.route('**/assets/js/toc_generator.js*', route => route.abort());
  await outlineFallback(page);
}

const cases = [
  ['Offline reading with JavaScript disabled', outlineFallback],
  ['Reading when just the outline fails', unavailableOutline],
  ['#01 visible lesson with all answers closed', visibleChemistry],
  ['#04 short mobile menu', shortMenu],
  ['#04 rotate and enlarge navigation', zoomedNavigation],
  ['#05 collapsed resource headings', disclosures],
  ['#05 nested resources and closed answers', nestedDetails],
  ['#05 late deep link in a long outline', longOutline],
  ['#22 lesson controls', lessonControls],
  ['#24 switch reading position', language],
  ['#24 immediate scroll and enlarged text', zoomedReading],
  ['#25 filter Escape', escapeFilter],
  ['#25 keyboard filter in a short drawer', shortFilter],
  ['#30 exercise fragments show the start of the question', exerciseFragments],
  ['#39 print from both themes', printStyles],
  ['#42 single reading progress', progress],
  ['#42 ordinary page progress and print', ordinaryPage]
];

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const only = process.argv.find(arg => arg.startsWith('--only='))?.slice(7).split(',');
    for (const [name, run] of cases) {
      if (only && !only.includes(name.slice(1, 3))) continue;
      const page = await browser.newPage({ reducedMotion: 'reduce', hasTouch: true, javaScriptEnabled: run !== outlineFallback });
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
