const assert = require('node:assert/strict');

// Check the generated links only. Never navigate to PaperPick or sign in.
module.exports = async function checkExamTimetable(browser, origin) {
  assert.equal(new URL(origin).hostname, '127.0.0.1');
  for (const [prefix, lang, width] of [['', 'en', 1280], ['/zh', 'zh', 375]]) {
    const page = await browser.newPage({ viewport: { width, height: 820 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
    try {
      const modal = page.locator('#examDetailModal');
      for (const [code, course, unit] of [['PH03', 'physics', 'U3'], ['CH05', 'chemistry', 'U5'], ['AC01']]) {
        // Load a fresh document for each shared URL, including the initial fragment.
        await page.goto('about:blank');
        await page.goto(origin + prefix + '/timetable/#' + code, { waitUntil: 'domcontentloaded' });
        assert(await modal.isVisible(), code);
        assert.equal(await modal.locator('#modalExamCode').innerText(), code);
        const revision = modal.locator('#modalStudyLink');
        assert.equal(await revision.isVisible(), code === 'PH03');
        if (code === 'PH03') {
          assert.equal(await revision.evaluate(a => a.href), origin + prefix + '/alevel/a2-physics/#start-learning');
          assert.match(await modal.locator('#modalExamTimes').innerText(), /14:30–16:30[\s\S]*16:20–18:20/);
        }
        assert.equal(await modal.locator('#paperpickPractice').isVisible(), Boolean(unit));
        if (!unit) {
          assert.equal(await modal.locator('#paperpickPractice a[href]').count(), 0);
        } else {
          for (const [id, view] of [['paperpickQuestions', 'questions'], ['paperpickDaily', 'overview']]) {
            const link = modal.locator('#' + id);
            assert(await link.isVisible());
            const url = new URL(await link.getAttribute('href'));
            assert.equal(url.origin, 'https://paperpick.app');
            assert.equal(url.pathname, '/' + course + '/');
            assert.equal(url.searchParams.get('unit'), unit);
            assert.equal(url.searchParams.get('view'), view);
            assert.equal(url.searchParams.get('lesson_lang'), lang);
            if (view === 'questions') assert.equal(url.searchParams.get('units'), unit);
            else assert.equal(url.hash, '#study=daily&minutes=15&reserve=0');
          }
        }
        await page.keyboard.press('Escape');
        await modal.waitFor({ state: 'hidden' });
      }

      // A fragment-only navigation keeps the current document and its dialog alive.
      const timetable = origin + prefix + '/timetable/';
      for (const code of ['PH03', 'CH05', 'AC01']) {
        await page.goto(timetable + '#' + code);
        await modal.locator('#modalExamCode').filter({ hasText: code }).waitFor();
        assert.equal(await modal.locator('#paperpickPractice a[href]').count(), code === 'AC01' ? 0 : 2);
        if (code === 'CH05') assert.match(await modal.locator('#paperpickQuestions').getAttribute('href'), /\/chemistry\/\?unit=U5&/);
      }
      await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'hidden' });
      assert.equal(await page.evaluate(() => document.body.style.overflow), '');
      assert.equal(new URL(page.url()).hash, '');
      await page.goto(timetable + '#PH03');
      await modal.waitFor({ state: 'visible' });
      await page.goto(timetable + '#CS01');
      await modal.waitFor({ state: 'hidden' });
      assert.equal(new URL(page.url()).hash, '#CS01');

      await page.locator('[data-view-mode="list"]').click();
      const search = page.locator('[data-timetable-search]');
      for (const [cohort, numbers] of [['ALL', '12345'], ['AS', '12'], ['A2', '345']]) {
        await page.locator('[data-cohort="' + cohort + '"][data-cohort-filter]').click();
        for (const [subject, terms] of [['PH', ['物理', 'Physics']], ['FM', ['高等数学', '进阶数学', 'Further Mathematics']]]) {
          for (const term of terms) {
            await search.fill(term);
            const codes = await page.locator('.ledger-row:visible .unit-code').allInnerTexts();
            assert.deepEqual(codes.sort(), [...numbers].map(n => subject + '0' + n), term + ' ' + cohort);
          }
        }
      }
      await page.locator('[data-cohort-filter][data-cohort="ALL"]').click();
      await search.fill('BL04');
      assert.equal(await page.locator('.ledger-row .exam-times.unlisted').count(), 1);
      await search.fill('EC01');
      const warning = page.locator('.ledger-row .exam-times > span:has(b)');
      assert.equal(await warning.count(), 1);
      assert.match(await warning.innerText(), /19:10–20:40/);
      await search.fill('CS01');
      const empty = page.locator('[data-timetable-empty]');
      assert(await empty.isVisible());
      assert.equal(new URL(await empty.locator('a').evaluate(a => a.href)).pathname, '/assets/pdf/exam-timetable-1X27.pdf');
      await page.locator('[data-view-mode="calendar"]').click();
      await empty.locator('[data-clear-filters]').click();
      assert(await search.evaluate(el => el === document.activeElement));
      assert.equal(await page.locator('[data-filter-count]').innerText(), '41');
      assert(await empty.isHidden());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  }
};
