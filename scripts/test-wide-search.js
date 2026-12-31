// Run after Jekyll and Pagefind. By default overlay only the working search.js
// on the read-only build. Use --built to exercise the integrated build as-is.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const site = path.resolve(root, process.argv.find(arg => arg.startsWith('--site-dir='))?.slice(11) || '_site');
const built = process.argv.includes('--built');
const origin = 'http://127.0.0.1';
const heat = 'alevel/a2-physics/thermal-physics/';
const charge = 'alevel/a2-physics/capacitor-charge-and-discharge/#time-constant-and-time-to-halve';

(async () => {
  assert(fs.existsSync(path.join(site, 'pagefind/pagefind-entry.json')), 'Build the bilingual Pagefind index first');
  const browser = await chromium.launch({ args: [
    '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'
  ] });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce' });
    const errors = [];
    let fallback = false, failIndex = false, downloads = 0, pendingPractice;
    // All responses come from disk or the test. No HTTP server or live APIs.
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin || request.method() !== 'GET') return route.abort();
      const key = url.pathname;
      if (key.includes('/api/')) return route.fulfill({ status: 503, json: {} });
      if (fallback && key.startsWith('/pagefind/')) return route.fulfill({ status: 503 });
      if (key === '/assets/search.json') {
        downloads++;
        if (failIndex) return route.fulfill({ status: 503 });
      }
      if (key === '/assets/practice-search.json' && pendingPractice) {
        await pendingPractice;
        return route.abort();
      }
      const dir = !built && key === '/assets/js/search.js' ? root : site;
      const file = path.join(dir, decodeURIComponent(key), key.endsWith('/') ? 'index.html' : '');
      if (!file.startsWith(dir + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
        return route.fulfill({ status: 404 });
      }
      return route.fulfill({ path: file });
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(10000);
    const field = page.locator('#search-input');
    const status = page.locator('#search-status');
    const links = page.locator('#search-results a');
    const active = page.locator('#search-results a:focus');
    const key = name => page.keyboard.press(name);
    const href = link => link.evaluate(a => a.href);
    const open = async url => {
      await page.goto(origin + url);
      if (!await field.isVisible()) await key('Control+k');
      await field.waitFor();
    };
    const search = async query => {
      await field.fill(query);
      await page.locator('#search-results:visible').waitFor();
      return href(links.first());
    };
    const focusedIndex = () => links.evaluateAll(rows => {
      const link = document.activeElement;
      const view = document.querySelector('#search-results').getBoundingClientRect();
      const box = link.getBoundingClientRect();
      return box.bottom > view.top && box.top < view.bottom ? rows.indexOf(link) : -1;
    });

    for (const [prefix, width] of [['/zh/', 390], ['/', 1280]]) {
      await page.setViewportSize({ width, height: 650 });
      for (fallback of [false, true]) {
        const before = downloads;
        await open(prefix + 'questions/');
        for (const query of ['比热容（specific heat capacity）', 'specific heat capacity 比热容', 'PH-04 比热容specific heat capacity']) {
          assert.equal(await search(query), origin + prefix + heat + '#specific-heat-and-latent-heat', query);
        }
        for (const title of ['Study methods', '学习方法']) {
          assert.equal(await search(title), origin + prefix + 'study-methods/', title);
        }
        assert.equal(await search('热学 Thermal Physics'), origin + prefix + heat);
        assert.equal(await search('时间常数 time constant'), origin + prefix + charge);
        assert.equal(await search('Why is 37% left after one time constant?'), origin + prefix + charge);
        assert.equal(await search('电容 37% ＰＨ－０３'), origin + prefix + charge);
        assert.equal(await search('EC01').then(url => new URL(url).pathname), '/economics/');
        assert.equal(await links.count(), 1, 'EC in a matrix is not an EC01 lesson');
        for (const query of ['PH 04 电容 37%', 'PH99', 'PH99电容', 'zjxnoodle']) {
          assert.equal(await search(query), origin + prefix + 'questions/', query);
          assert.equal(await status.innerText(), await status.getAttribute('data-no_matches'));
        }
        await field.press('Enter');
        assert(await field.evaluate(el => el === document.activeElement), 'Enter must not open a zero-result suggestion');
        await key('ArrowDown');
        assert.equal(await href(active), origin + prefix + 'questions/');
        await key('ArrowUp');
        await field.fill('');
        assert.equal(await status.innerText(), '');
        assert.equal(await links.first().isVisible(), false);
        assert.equal(downloads - before, Number(fallback), 'Only the fallback uses search.json, once per document');
        console.log(prefix, fallback ? 'fallback' : 'Pagefind', 'bilingual terms, scope and empty state passed');
      }
    }

    fallback = false;
    await page.setViewportSize({ width: 390, height: 650 });
    await open('/zh/alevel/a2-physics/#search=PH03');
    await links.first().waitFor();
    assert.equal(await field.inputValue(), 'PH03');
    const landing = await search('PH04');
    await field.press('Enter');
    await page.waitForURL(origin + '/zh/alevel/a2-physics/#ph04-thermal-physics');
    await page.goBack();
    assert.equal(await href(active), landing, 'hashchange must not overwrite the result restored by popstate');
    assert.equal(await field.inputValue(), 'PH04');
    await page.goForward();
    await page.locator('#ph04-thermal-physics:focus').waitFor();

    // Hold the optional request until the page results are usable.
    let release;
    pendingPractice = new Promise(resolve => { release = resolve; });
    try {
      await open('/questions/');
      assert.equal(await search('比热容（specific heat capacity）'), origin + '/' + heat + '#specific-heat-and-latent-heat');
    } finally {
      pendingPractice = null;
      release();
    }
    await search('PH03');
    assert.equal(await links.count(), 10);
    assert.equal(await page.locator('#search-results .search-practice-link').count(), 1, 'Retry the optional index');
    await field.press('ArrowDown');
    assert.equal(await focusedIndex(), 0);
    await key('PageDown');
    const next = await focusedIndex();
    assert(next > 0, 'PageDown moves focus to a visible result');
    await key('PageUp');
    const previous = await focusedIndex();
    assert(previous >= 0 && previous < next);
    await key('Home');
    assert.equal(await focusedIndex(), 0);
    await key('End');
    assert.equal(await focusedIndex(), 9);
    const lesson = await href(active);
    assert.equal(new URL(lesson).origin, origin);
    await key('Enter');
    await page.waitForURL(lesson);
    await page.goBack();
    assert.equal(await href(active), lesson);
    assert.equal(await focusedIndex(), 9);
    await key('Escape');
    await field.waitFor({ state: 'hidden' });

    fallback = failIndex = true;
    const before = downloads;
    await open('/zh/questions/');
    await field.fill('比热容');
    await page.waitForFunction(() => {
      const el = document.querySelector('#search-status');
      return el.textContent === el.getAttribute('data-search_error');
    });
    failIndex = false;
    await field.press('Enter');
    await links.first().waitFor();
    assert.equal(await href(links.first()), origin + '/zh/' + heat + '#specific-heat-and-latent-heat');
    assert.equal(downloads - before, 2);
    assert.deepEqual(errors, []);
    console.log('Search history, keyboard paging, stalled practice index and same-query retry passed.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
