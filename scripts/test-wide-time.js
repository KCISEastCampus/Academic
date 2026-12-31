// Run after Jekyll with Playwright on NODE_PATH. No server or network is needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const option = process.argv.find(arg => arg.startsWith('--site-dir='));
const site = path.resolve(__dirname, '..', option?.slice('--site-dir='.length) || '_site');
const origin = 'http://127.0.0.1';
const errors = [];

async function check(browser, prefix, timezoneId, width, mode) {
  const url = origin + prefix + '/timetable/';
  const page = await browser.newPage({
    viewport: { width, height: 780 }, timezoneId, reducedMotion: 'reduce',
    javaScriptEnabled: mode !== 'disabled', serviceWorkers: 'block'
  });
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const request = route.request();
    const { origin: host, pathname } = new URL(request.url());
    if (host !== origin || request.method() !== 'GET') return route.abort();
    if (pathname === prefix + '/timetable/') {
      const html = fs.readFileSync(path.join(site, pathname, 'index.html'), 'utf8');
      return route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: html.replace(/<link rel="(?:preconnect|dns-prefetch)"[^>]*>/g, '')
      });
    }
    if (mode === 'blocked' && pathname === '/assets/js/exam_timetable.js') return route.abort();
    if (pathname.startsWith('/assets/')) return route.fulfill({ path: path.join(site, pathname) });
    // Navigation targets are only placeholders for Back. No API calls or form submissions.
    if (request.isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: '<p>Fixture</p>' });
    return route.fulfill({ json: [] });
  });
  const find = selector => page.locator(selector);
  const search = find('[data-timetable-search]');
  const modal = find('#examDetailModal');
  try {
    await page.goto(url + (mode === 'interactive' ? '' : '#EC01'));
    const { exams, subjects } = JSON.parse(await find('#exam-timetable-data').textContent());
    const ui = JSON.parse(await find('#exam-timetable-ui').textContent());
    const dates = [...new Set(exams.map(e => e.date))].sort();
    const locale = prefix ? 'zh-CN' : 'en-GB';
    const format = (date, options) => new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' })
      .format(new Date(date + 'T00:00:00Z'));
    assert.equal(exams.length, 41);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);

    if (mode !== 'interactive') {
      assert(await search.isHidden());
      assert.equal(await find('[data-cohort-filter]:visible, [data-view-mode]:visible, .timetable-loading:visible').count(), 0);
      const rows = await find('[data-timetable-days] li[id]:visible').evaluateAll(items => items.map(item => ({
        code: item.id, date: item.closest('section').querySelector('h2 time').dateTime,
        text: item.innerText.replace(/\s+/g, ' '),
        times: Array.from(item.querySelectorAll('.exam-times .text-nowrap'), el => el.innerText),
        flags: item.querySelectorAll('.exam-times b').length
      })));
      assert.deepEqual(rows.map(row => row.date), exams.map(e => e.date).sort());
      assert.equal(rows.flatMap(row => row.times).length, 52);
      for (const exam of exams) {
        const row = rows.find(item => item.code === exam.code);
        const subject = subjects.find(item => item.name === exam.subject);
        assert.equal(row.date, exam.date);
        assert(row.text.includes(prefix ? subject.name_zh : subject.name));
        assert(row.text.includes(exam.duration) && row.text.includes(exam.title), exam.code);
        assert.deepEqual(row.times, exam.school_sessions.map(s => s.start + '–' + s.end));
        assert.equal(row.text.includes(ui.unlisted), !row.times.length);
        assert.equal(row.flags, Number(exam.code === 'EC01'));
        assert.equal(row.text.includes(ui.time_conflict), exam.code === 'EC01');
      }
      assert(await find('#EC01:target time').isVisible());
      assert(await find('#EC01').evaluate(el => el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().top < innerHeight));
      return;
    }

    await find('[data-view-mode="list"]').click();
    const headings = await find('.ledger-date-title:visible').allInnerTexts();
    assert.deepEqual(headings, dates.map(date => format(date, {
      weekday: 'long', year: 'numeric', month: 'long', day: '2-digit'
    })));
    const cells = await find('.cal-exam-chip').evaluateAll(chips => chips.map(chip => {
      const cell = chip.closest('.cal-cell');
      return [chip.dataset.examId, Number(cell.querySelector('.cal-day-num').textContent),
        Array.from(cell.parentNode.children).indexOf(cell) % 5 + 1];
    }));
    assert.deepEqual(cells.sort(), exams.map(e => [e.id, Number(e.date.slice(-2)), new Date(e.date).getUTCDay()]).sort());
    for (const [query, expected] of [
      ['Physics · Paper 3', ['PH03']], ['物理 · ＰＨ０３', ['PH03']], ['PH 03', ['PH03']],
      ['高数FM03', ['FM03']], ['A2 Physics', ['PH03', 'PH04', 'PH05']], ['物理 FM03', []]
    ]) {
      await search.fill(query);
      assert.deepEqual((await find('.ledger-row:visible .unit-code').allInnerTexts()).sort(), expected, query);
      assert.equal(await find('[data-filter-count]').innerText(), String(expected.length));
    }
    await find('[data-clear-filters]').click();
    const ph = exams.find(e => e.code === 'PH03');
    await find('[data-subject-filter]').selectOption('physics');
    await find('[data-cohort-filter][data-cohort="A2"]').click();
    await search.fill(ph.code);
    if (width < 680) {
      await find('[data-view-mode="calendar"]').click();
      await find('[data-mobile-date="' + ph.date + '"]').click();
    }

    // Chromium can restore select/input values even when the document is rebuilt.
    // The displayed results, mode, cohort and mobile selection must agree with them.
    await find('.timetable-breadcrumb a[href$="/revision/"]').click();
    await page.waitForURL(origin + prefix + '/revision/');
    await page.goBack();
    assert.equal(page.url(), url);
    assert.equal(await search.inputValue(), ph.code);
    assert.equal(await find('[data-subject-filter]').inputValue(), 'physics');
    assert.equal(await find('[data-cohort-filter][aria-pressed="true"]').getAttribute('data-cohort'), 'A2');
    assert.equal(await find('[data-filter-count]').innerText(), '1');
    assert.equal(await find('[data-exam-id]:visible').getAttribute('data-exam-id'), ph.id);
    assert.equal(await find('[data-view-mode][aria-pressed="true"]').getAttribute('data-view-mode'), width < 680 ? 'calendar' : 'list');
    if (width < 680) {
      await search.fill('PH04');
      assert.equal(await find('[data-mobile-date][aria-pressed="true"]').getAttribute('data-mobile-date'), ph.date);
      await search.fill(ph.code);
    }
    await find('[data-view-mode="list"]').click();
    await find('.ledger-row .exam-title-line').click();
    assert.equal(await find('#modalExamDate').innerText(), format(ph.date, { day: '2-digit', month: 'long', year: 'numeric' }));
    assert.equal(await find('#modalExamDay').innerText(), format(ph.date, { weekday: 'long' }));
    for (const s of ph.school_sessions) assert((await find('#modalExamTimes').innerText()).includes(s.start + '–' + s.end));
    await page.keyboard.press('Control+k');
    await find('#siteSearchDialog').waitFor();
    await page.keyboard.press('Escape');
    await find('#siteSearchDialog').waitFor({ state: 'hidden' });
    assert(await modal.isVisible(), 'Escape dismisses only the top dialog');
    await page.keyboard.press('Escape');
    assert(await find('.exam-details-trigger:focus').isVisible());

    await find('[data-view-mode="calendar"]').click();
    await find('[data-exam-id]:visible').click();
    await page.setViewportSize({ width: width < 680 ? 1100 : 375, height: 740 });
    await page.keyboard.press('Escape');
    assert.equal(await find('button[data-exam-id]:visible:focus').getAttribute('data-exam-id'), ph.id);
    assert.equal(await page.evaluate(() => document.body.style.overflow), '');
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true, args: [
    '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'
  ] });
  try {
    for (const [prefix, zone, width] of [['', 'Pacific/Honolulu', 1280], ['/zh', 'Pacific/Kiritimati', 375]]) {
      for (const mode of ['interactive', 'disabled', 'blocked']) {
        await check(browser, prefix, zone, mode === 'disabled' ? 320 : width, mode);
        assert.deepEqual(errors, []);
        console.log('Timetable passed', prefix || '/en', zone, mode);
      }
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
