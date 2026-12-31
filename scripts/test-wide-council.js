// Standalone Playwright regression. Use only synthetic documents and GET fixtures.
// No running server, real rosters, photo files, or suggestion submissions.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const origin = 'http://127.0.0.1:41739';
const styles = ['vendor/bootstrap/5.3.3/css/bootstrap.min.css', 'css/variables.css', 'css/style.css', 'css/student_council.css'];
const assets = new Set([...styles, 'js/council-portal.js', 'js/forum.js'].map(file => '/assets/' + file));
const fixtures = {
  news: `<div class="sc-filters" hidden>
    <button id="all">All</button><button id="tag-events">Events</button><span data-results></span>
    </div>${['events', 'other'].map(tag => `<article data-tags="tag-${tag}">
      <h2 class="news-title"><a href="/story/?from=news_archive">${tag}</a></h2></article>`).join('')}`,
  story: `<div class="sc-article"><article class="post-content"><div class="sc-gallery">
    ${[1, 2, 3].map(i => `<figure><a href="/original-${i}"><img src="/preview-${i}" alt="Example photo ${i} with a short caption."></a></figure>`).join('')}
    <dialog class="sc-viewer"><div class="sc-viewer-bar">
      <a class="sc-link" data-original>Open original</a><button data-close autofocus>×</button>
    </div><img alt=""><div class="sc-viewer-bar">
      <button data-prev>←</button><p role="status"></p><button data-next>→</button>
    </div></dialog></div></article></div>`,
  feedback: `<div data-context hidden><b data-lesson-title></b><a data-lesson-read></a><a data-lesson-check></a></div>
    <p data-preview hidden>Test</p><div data-offline hidden><button data-retry>Retry</button></div>
    <form data-box hidden>
      <select id="sc-kind"><option value="events">Events</option><option value="academic">Academic</option></select>
      <div data-study-choice hidden><select id="sc-study">
        <option value="">None</option><option value="A" data-title="One" data-read="/a" data-check="/b">Lesson A</option>
      </select><small id="sc-study-note" hidden><span data-label-preview></span> counts toward the limit</small></div>
      <textarea id="sc-message" maxlength="800"></textarea><span data-count></span><button type="submit">Send</button>
    </form><button data-again hidden>Again</button><p data-message role="status"></p>`,
  events: `<section data-forum data-end="2026-12-29T03:20:00Z" data-finish="2026-12-29T03:52:00Z"
      data-status-url="/academic-forum/api/state" data-mask="12"><span class="sc-state"></span>
    <div class="sc-event-actions">
      <div data-forum-show="ended" hidden><a id="archive" href="/library/">Library</a></div>
      <a data-ask hidden href="/ask/">Ask</a><a data-details href="#schedule" data-forum-show="available closed">Times</a>
      <small data-info hidden></small><small data-unavailable hidden></small>
    </div></section>`
};

async function check(page, lang) {
  const go = name => page.goto(origin + '/' + name);
  const el = sel => page.locator(sel);
  const focused = sel => el(sel + ':focus').waitFor();
  await go('news#tag-events');
  await el('.skip-link').press('Enter');
  await focused('#main-content');
  assert.equal(new URL(page.url()).hash, '#tag-events');
  assert.equal(await el('[data-tags]:visible').count(), 1);
  assert(await page.evaluate(() => document.querySelector('h1').getBoundingClientRect().top >= 64));
  await page.emulateMedia({ forcedColors: 'active' });
  assert.equal(await el('#tag-events').evaluate(n => getComputedStyle(n).textDecorationLine), 'underline');
  await page.emulateMedia({ forcedColors: 'none' });
  await el('#all').press('Space');
  await page.goBack();
  await el('#tag-events[aria-pressed="true"]').waitFor();

  await go('story');
  const photos = el('figure a');
  await photos.first().press('Enter');
  const viewer = el('dialog[open]');
  await viewer.locator('img').evaluate(img => img.decode());
  assert(await viewer.evaluate(d => d.scrollHeight <= d.clientHeight + 1), 'landscape controls must fit');
  await page.keyboard.press('Control+ArrowRight');
  assert.match(await el('[data-original]').getAttribute('href'), /original-1$/);
  await page.keyboard.press('ArrowRight');
  const error = lang === 'en' ? 'Preview unavailable' : '预览加载失败';
  await viewer.locator('[role=status]').filter({ hasText: error }).waitFor();
  assert.match(await el('[data-original]').getAttribute('href'), /original-2$/);
  await page.keyboard.press('ArrowRight');
  await viewer.locator('img').evaluate(img => img.decode());
  assert.match(await viewer.locator('[role=status]').textContent(), /^3 \/ 3 · Example photo 3 with a short caption\.$/);
  await page.keyboard.press('Escape');
  await focused('figure a');

  await go('feedback?topic=academic');
  await el('[data-retry]').press('Enter');
  await focused('#sc-kind');
  const study = el('#sc-study');
  assert.equal(await study.getAttribute('aria-describedby'), null);
  await study.selectOption('A');
  assert.equal(await study.getAttribute('aria-describedby'), 'sc-study-note');
  const draft = el('#sc-message');
  const label = (await el('[data-label-preview]').textContent()).length + 1;
  await draft.fill('x'.repeat(800 - label));
  assert.equal(await el('[data-count]').textContent(), '800 / 800');
  assert.equal(await el('[data-message]').textContent(), '');
  await draft.press('y');
  assert.equal(await draft.getAttribute('aria-invalid'), 'true');
  assert.match(await el('[data-message]').textContent(), /800/);
  const value = await draft.inputValue();
  await el('.skip-link').press('Enter');
  await el('#sc-kind').selectOption('events');
  await page.goBack();
  await el('[data-context]').waitFor();
  assert.equal(await el('#sc-kind').inputValue(), 'academic');
  assert.equal(await study.inputValue(), 'A');
  assert.equal(await el('[data-count]').textContent(), '801 / 800');
  assert.match(await el('[data-lesson-read]').getAttribute('href'), /\/a$/);
  await page.goForward();
  await el('[data-context]').waitFor({ state: 'hidden' });
  assert.equal(await draft.inputValue(), value);
  assert.equal(await draft.getAttribute('aria-invalid'), 'false');
  assert.equal(await el('[data-message]').textContent(), '');

  await page.clock.install({ time: new Date('2026-12-29T03:19:00Z') });
  await go('events');
  await el('[data-ask]').focus();
  await page.clock.fastForward(61000);
  await focused('[data-details]');
  await page.clock.fastForward(32 * 60000);
  await focused('#archive');
}

async function main() {
  const browser = await chromium.launch({ args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'] });
  try {
    for (const lang of ['en', 'zh-CN']) {
      const page = await browser.newPage({ viewport: { width: 568, height: 320 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(6000);
      const errors = [];
      let connects = 0;
      page.on('pageerror', e => errors.push(e.message));
      await page.route('**/*', route => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() !== 'GET' || url.origin !== origin) {
          errors.push('Unexpected request');
          return route.abort();
        }
        const file = url.pathname;
        if (assets.has(file)) return route.fulfill({ path: path.join(__dirname, '..', file) });
        if (file === '/student-council/api/feedback') return route.fulfill({ json: { open: ++connects > 1, preview: true } });
        if (file === '/academic-forum/api/state') return route.fulfill({ json: { open: true, paused: false, mask: 12 } });
        if (/^\/preview-[13]$/.test(file)) return route.fulfill({ contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"></svg>' });
        const body = fixtures[file.slice(1)];
        if (!body) return route.abort();
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><html lang="${lang}">
          ${styles.map(file => `<link rel="stylesheet" href="/assets/${file}">`).join('')}
          <script defer src="/assets/js/council-portal.js"></script>
          ${file === '/events' ? '<script defer src="/assets/js/forum.js"></script>' : ''}
          <body class="sc-site"><a class="skip-link" href="#main-content">Skip</a>
          <nav style="position:sticky;top:0;height:64px"></nav>
          <main id="main-content" tabindex="-1" style="min-height:150vh" class="sc-width sc-main">
            <h1>Test</h1>${body}</main></body></html>` });
      });
      await check(page, lang);
      assert.deepEqual(errors, []);
      await page.close();
      console.log(lang + ' council keyboard, filters, gallery, feedback history and event cutoffs passed.');
    }
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
