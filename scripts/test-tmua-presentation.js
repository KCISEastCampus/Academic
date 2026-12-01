const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'admissions/tmua-esat/index.html'), 'utf8').replace(/\r\n/g, '\n');
const original = execFileSync('git', ['show', 'e4641cdb9528adab65c37b1a019792192b8236ce:admissions/tmua-esat/index.html'], { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }).replace(/\r\n/g, '\n');
const layout = fs.readFileSync(path.join(root, '_layouts/subjects.html'), 'utf8');
assert(html.includes('layout: subjects'));
assert(!html.includes('<html'));
assert(layout.includes('<header class="subject-header">'));
assert(layout.includes('{% include breadcrumb.html skip_parent=page.breadcrumb_skip_parent %}'));
assert(!html.includes('<header class="notes-header">'));
for (const pattern of [/<main[^>]*>([\s\S]*?)<\/main>/, /const PROBLEMS = (.*);/, /<footer class="notes-credit">([\s\S]*?)<\/footer>/]) {
  assert(html.match(pattern)[1] === original.match(pattern)[1], 'Protected content must not change');
}
const map = JSON.parse(html.match(/const IMGMAP = (.*);/)[1]);
const sizes = JSON.parse(fs.readFileSync(path.join(root, '_data/tmua_figure_sizes.json'), 'utf8').replace(/^\uFEFF/, ''));
assert.equal(Object.keys(sizes).length, Object.keys(map).length);
const context = vm.createContext({ IMGMAP: map, FIGURE_SIZES: sizes });
vm.runInContext(html.slice(html.indexOf('function hydrateImgs('), html.indexOf('function wrapInlineMath(')), context);
for (const [key, size] of Object.entries(sizes)) {
  assert(fs.existsSync(path.join(root, map[key])));
  for (const question of [false, true]) {
    const image = {
      dataset: { fig: key },
      classList: { contains: () => question },
      removeAttribute(name) { assert.equal(name, 'data-fig'); delete this.dataset.fig; },
      set src(value) {
        assert(this.width > 0 && this.height > 0, 'Reserve space before requesting the image');
        assert.equal(this.loading, 'lazy');
        assert.equal(this.decoding, 'async');
        assert.equal(value, map[key]);
      }
    };
    context.images = { querySelectorAll: () => [image] };
    vm.runInContext('hydrateImgs(images)', context);
    assert(image.height <= (question ? 380 : 420));
    assert(Math.abs(image.width - image.height * size[0] / size[1]) <= 1 + size[0] / size[1]);
  }
}

const content = { dataset: {} };
let concise = false;
let refreshes = 0;
context.document = {
  body: { classList: { contains: () => concise } },
  getElementById: (id) => id === 'content-container' ? content : { dispatchEvent() {} }
};
context.generateTOC = () => refreshes++;
context.Event = Event;
vm.runInContext(html.slice(html.indexOf('function refreshNotesTOC('), html.indexOf("modeBtn.addEventListener('click', refreshNotesTOC)")), context);
for (const mode of [false, true]) {
  concise = mode;
  vm.runInContext('refreshNotesTOC()', context);
  const selectors = content.dataset.tocHeadings.split(', ');
  for (const tag of ['h2', 'h3']) {
    assert(selectors.includes('.ver-both ' + tag));
    assert(selectors.includes((mode ? '.ver-concise ' : '.ver-full ') + tag));
    assert(!selectors.includes((mode ? '.ver-full ' : '.ver-concise ') + tag));
  }
}
assert.equal(refreshes, 2);
assert.match(fs.readFileSync(path.join(root, 'assets/css/tmua-notes.css'), 'utf8'), /figure\.fig img, \.tmua-notes img\.qfig \{ height: auto; \}/);
assert(!/\.tmua-notes table\s*\{/.test(fs.readFileSync(path.join(root, 'assets/css/tmua-notes.css'), 'utf8')), 'Use shared subjects table layout, not a block-level table');
console.log('Passed: protected content unchanged, 431 figure sizes, lazy loading and shared headings in both modes.');

// Pass the origin of a served Jekyll build to run the Chromium regression as well.
async function checkProblemPanel(origin) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    await page.goto(new URL('/admissions/tmua-esat/m2_number/', origin).href, { waitUntil: 'domcontentloaded' });
    const question = page.locator('.ver-full [data-pid="m2-002"]');
    const panel = page.locator('#panel');
    const close = panel.getByRole('button', { name: '关闭', exact: true });
    const focusIs = locator => locator.evaluate(element => document.activeElement === element);
    await question.focus();
    await page.keyboard.press('Enter');
    await close.waitFor();
    assert(await focusIs(close), 'Opening a problem focuses the close control');
    for (const key of ['Shift+Tab', 'Tab', 'Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      assert(await panel.evaluate(dialog => dialog.contains(document.activeElement)), `${key} must keep focus in the open phone panel`);
    }
    assert(await panel.evaluate(dialog => dialog.matches(':modal')), 'Phone presents a native modal');
    assert(await panel.getByRole('heading').first().isVisible(), 'The dialog displays its problem title');
    await panel.locator('img[src]').first().waitFor();
    assert.equal(await panel.locator('img[data-fig]').count(), 0, 'Problem figures are hydrated');
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    assert(await focusIs(question), 'Escape restores the exact question button');

    await page.keyboard.press('Enter');
    await close.waitFor();
    const title = await panel.locator('#panel-title').textContent();
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.waitForFunction(() => document.querySelector('#panel[open]:not(:modal)'));
    assert.equal(await panel.locator('#panel-title').textContent(), title, 'Resize keeps the selected problem');
    const chapterBounds = await page.locator('#content-container > main').boundingBox();
    const panelBounds = await panel.boundingBox();
    assert(chapterBounds.x + chapterBounds.width <= panelBounds.x, 'Wide panel occupies its own column');
    await page.keyboard.press('Shift+Tab');
    assert(await panel.evaluate(dialog => !dialog.contains(document.activeElement)), 'Wide panel lets focus return to the page');

    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForFunction(() => document.querySelector('#panel:modal'));
    assert(await focusIs(close), 'Resizing to the modal brings outside focus into it');
    await close.click();
    await panel.waitFor({ state: 'hidden' });
    assert(await focusIs(question), 'Close restores the question after resizing');
    console.log('Passed: phone dialog keyboard focus and dismissal, problem figures, and non-overlapping wide panel across resize.');
  } finally {
    await browser.close();
  }
}

if (process.argv[2]) {
  checkProblemPanel(process.argv[2]).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
