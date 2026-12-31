// Headless Chromium, local files only. After a build, run this directly.
// For a read-only build, pass --site-dir=PATH and --source-assets to try the four reading scripts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const site = path.resolve(process.argv.find(arg => arg.startsWith('--site-dir='))?.slice(11) || path.join(root, '_site'));
const overlay = process.argv.includes('--source-assets');
const origin = 'http://127.0.0.1';
const evolution = '/alevel/a2-biology/evolution/';
const desktop = { width: 1360, height: 800 };
const mobile = { width: 390, height: 844 };

function localFiles(route) {
  const request = route.request();
  const url = new URL(request.url());
  if (url.origin !== origin || request.method() !== 'GET' || url.pathname.startsWith('/api/')) return route.abort();
  const name = decodeURIComponent(url.pathname.slice(1)) + (url.pathname.endsWith('/') ? 'index.html' : '');
  const source = /^assets\/js\/(image_modal|image_lazy_load|toc_generator|table_wrapper)\.js$/.test(name);
  const directory = overlay && source ? root : site;
  const file = path.resolve(directory, name);
  if (!file.startsWith(directory + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return route.fulfill({ status: 404 });
  }
  return route.fulfill({ path: file });
}

async function settle(page) {
  await page.evaluate(async () => {
    await window.MathJax?.startup?.promise;
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

async function open(page, route, viewport) {
  await page.setViewportSize(viewport);
  await page.goto(origin + route);
  await settle(page);
}

async function portrait(page) {
  // Chromium may preload a lazy image at different distances. Hold the
  // response to exercise opening the original while the preview is pending.
  let release;
  const delayed = new Promise(resolve => { release = resolve; });
  await page.route('**/bl03-selection.svg', async route => {
    await delayed;
    await route.fallback();
  });
  await open(page, evolution, { width: 1360, height: 600 });
  const trigger = page.locator('#content-container .image-zoom-trigger').first();
  await trigger.waitFor();
  const img = trigger.locator('img');
  const initial = await img.evaluate(i => [i.dataset.lazyPending, i.getBoundingClientRect().height]);
  assert.equal(initial[0], 'true', 'The far diagram starts deferred');
  await trigger.scrollIntoViewIfNeeded();
  await trigger.press('Enter');
  await page.waitForSelector('#imageModalOverlay[open]');
  assert.equal(await page.locator('#imageModalImg').getAttribute('src'), await img.getAttribute('data-src'));
  release();
  await page.waitForFunction(() => {
    const img = document.querySelector('#content-container img');
    return !img.dataset.lazyPending && img.complete && img.naturalWidth > 0;
  });
  assert(Math.abs((await img.boundingBox()).height - initial[1]) < 1, 'Loading preserves the portrait layout');
  await page.waitForSelector('#imageModalZoom:enabled');
  assert(await page.locator('#imageModalClose').evaluate(b => b === document.activeElement));
  const fitted = await page.locator('#imageModalImg').evaluate(i => {
    const box = i.getBoundingClientRect();
    return Math.min(box.width, box.height * i.naturalWidth / i.naturalHeight);
  });
  assert.equal(await page.locator('#imageModalImg').getAttribute('alt'), await img.getAttribute('alt'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  const enlarged = await page.locator('#imageModalImg').boundingBox();
  assert(Math.abs(enlarged.width - 4 * fitted) < 1, '4× must exclude object-fit margins: ' + enlarged.width + ' / ' + fitted);
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => {
    const pane = document.querySelector('.image-modal-content');
    return pane === document.activeElement && pane.scrollLeft > 0 && pane.scrollTop > 0;
  });
  // Reproduce Escape followed by Enter in the same frame, before the native
  // close event from the previous opening can run.
  await trigger.evaluate(button => {
    document.getElementById('imageModalOverlay').close();
    button.click();
  });
  await settle(page);
  assert(await page.evaluate(() => document.querySelector('#imageModalOverlay[open].active') &&
    document.querySelector('#imageModalImg').hasAttribute('src') &&
    document.querySelector('#imageModalZoom').getAttribute('aria-pressed') === 'false' &&
    document.activeElement.id === 'imageModalClose'));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.activeElement.matches('.image-zoom-trigger') &&
    document.body.style.overflow !== 'hidden');
}

async function interruptedJump(page) {
  await open(page, evolution, desktop);
  await page.locator('[data-toc-link][href="#drift"]').press('Enter');
  await page.mouse.move(900, 400);
  await page.mouse.wheel(0, -420);
  await page.waitForSelector('[data-toc-link][href="#selection-patterns"][aria-current]');
  assert(await page.locator('#drift').evaluate(h => h.getBoundingClientRect().top > 140 &&
    h.getBoundingClientRect().top < innerHeight && location.hash === '#drift'));
}

async function problemImages(page) {
  await open(page, '/admissions/tmua-esat/m2_number/', mobile);
  await page.locator('main .image-zoom-trigger').first().waitFor({ state: 'attached' });
  const problem = page.locator('.prob-btn[data-pid="m2-002"]:visible').first();
  for (const viewport of [mobile, { width: 1560, height: 890 }]) {
    await page.setViewportSize(viewport);
    await problem.press('Enter');
    const panel = page.locator('#panel[open]');
    const img = panel.locator('#panel-body img').first();
    await img.waitFor();
    const trigger = panel.locator('.image-zoom-trigger');
    assert.equal(await trigger.count(), 1, 'The dynamically inserted diagram needs one keyboard trigger');
    await trigger.press('Enter');
    await page.waitForSelector('#imageModalZoom:enabled');
    assert.equal(await page.locator('#imageModalImg').evaluate(i => i.currentSrc), await img.evaluate(i => i.currentSrc));
    await page.keyboard.press('Escape');
    await page.waitForSelector('#panel[open] .image-zoom-trigger:focus');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#panel[open]', { state: 'detached' });
    assert(await problem.evaluate(b => b === document.activeElement));
  }
}

async function collapsedSection(page) {
  await open(page, '/alevel/a2-biology/', desktop);
  const heading = page.locator('#learning');
  const summary = heading.locator('xpath=ancestor::details[1]/summary');
  await page.locator('[data-toc-link][href="#learning"]').press('Enter');
  assert(await heading.evaluate(h => h === document.activeElement && h.closest('details').open));
  await summary.press('Space');
  await page.waitForFunction(() => {
    const current = document.querySelector('[data-toc-link][aria-current="location"]');
    const target = current && document.getElementById(current.hash.slice(1));
    return target && !target.closest('details:not([open])');
  });
  assert(await summary.evaluate(s => s === document.activeElement && !s.parentElement.open));
  assert.equal(new URL(page.url()).hash, '#learning', 'Closing a section must not rewrite history');
}

async function endFragment(page) {
  await open(page, evolution + '#sources', { width: 1440, height: 1024 });
  assert(await page.locator('#sources').evaluate(h => h.getBoundingClientRect().top > 140 &&
    h.getBoundingClientRect().top < innerHeight && innerHeight + scrollY >= document.documentElement.scrollHeight - 1));
  const current = page.locator('[data-toc-link][aria-current="location"]');
  assert.equal(await current.getAttribute('href'), '#sources', 'Do not replace the last deep link with Practice');
  await page.locator('#siteLanguage').selectOption('zh-CN');
  await page.waitForURL(url => url.pathname === '/zh' + evolution);
  await settle(page);
  assert.equal(new URL(page.url()).hash, '#sources', 'Preserve the clamped section on the translated page');
  await page.locator('#drift').evaluate(h => h.scrollIntoView({ behavior: 'instant' }));
  await page.waitForSelector('[data-toc-link][href="#drift"][aria-current]');
  assert.equal(new URL(page.url()).hash, '#sources', 'Scrolling follows the reader without rewriting the deep link');
}

async function tableKeyboard(page) {
  await open(page, '/alevel/a2-chemistry/acids-bases-and-buffers/', { width: 320, height: 700 });
  const table = page.locator('details table.wide-table').first();
  const summary = table.locator('xpath=ancestor::details[1]/summary');
  const wrapper = table.locator('..');
  assert.equal(await wrapper.getAttribute('tabindex'), null);
  await summary.press('Enter');
  await page.waitForSelector('details[open] .table-wrapper[tabindex="0"]');
  await page.keyboard.press('Tab');
  assert(await wrapper.evaluate(w => w === document.activeElement && w.getAttribute('role') === 'region' &&
    w.getAttribute('aria-label').includes('Q4') && w.scrollWidth > w.clientWidth));
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.activeElement.scrollLeft > 0);
  assert.equal(await page.evaluate(() => scrollX), 0);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Space');
  await page.waitForSelector('details .table-wrapper[tabindex="0"]', { state: 'detached' });
  assert(await summary.evaluate(s => s === document.activeElement && !s.parentElement.open));
}

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--disable-background-networking'] });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce' });
    await context.route('**/*', localFiles);
    for (const check of [portrait, problemImages, collapsedSection, endFragment, interruptedJump, tableKeyboard]) {
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      try {
        await check(page);
        assert.deepEqual(errors, []);
        console.log('PASS', check.name);
      } catch (error) {
        process.exitCode = 1;
        console.error('FAIL', check.name, error.message, errors);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
