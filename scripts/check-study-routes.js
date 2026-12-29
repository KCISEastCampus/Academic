// Exercise the real built indexes, links and bilingual lesson anchors in the UX suite.
const assert = require('node:assert/strict');

const topics = [
  ['电容放电为什么是37%', 'Why is 37% left after one time constant?', 'PH03', 'time-constant-and-time-to-halve', 'question-1-one-time-constant', 'U3:3.9.1'],
  ['为什么 PI 要乘 x', 'When do I multiply a particular integral by x?', 'FM03', 'pi-overlap-check', 'pi-target-retry', 'FP2.11'],
  ['摩擦力一定等于 μR 吗', 'Is friction always equal to mu R?', 'MA05', 'friction-and-limiting-equilibrium', 'wall-check', 'M2.3']
];

async function checkDirectory(page, questions, lang) {
  const controls = page.locator('#question-filter');
  const field = controls.locator('input');
  const subject = controls.locator('select');
  const visible = () => page.locator('.question-row:visible').evaluateAll(items => items.map(item => item.id));
  await subject.selectOption('Mathematics');
  assert((await visible()).includes('MA05'), 'Mechanics belongs with mathematics');
  await field.fill('mu R');
  assert.deepEqual(await visible(), ['MA05']);
  await subject.selectOption('Physics');
  assert.deepEqual(await visible(), []);
  assert.equal(await controls.locator('[role=status]').innerText(), await controls.locator('[role=status]').getAttribute('data-empty'));
  assert(await page.locator('.question-quick a[href="#ask"]').isVisible());
  await field.fill(lang === 'zh' ? 'ph03 time constant' : 'ph03 电容');
  assert.deepEqual(await visible(), ['PH03']);
  assert.equal(await page.locator('.question-group:visible').count(), 1);
  assert.equal(await page.locator('.question-quick a:visible').count(), 2);
  assert((await controls.locator('[role=status]').innerText()).includes('1'));
  await controls.locator('button').click();
  assert(await field.evaluate(el => el === document.activeElement));
  assert.equal((await visible()).length, questions.length);
  await field.fill('FM03');
  await page.evaluate(() => { location.hash = 'MA02'; });
  await page.locator('#MA02').waitFor();
  assert.equal(await field.inputValue(), '');
}

async function checkSuggestion(page, home, q, lang, fits) {
  await page.goto(new URL(q.lessons[lang], home).href + '#' + q.check);
  const box = home + 'student-council/feedback/?topic=academic';
  const link = page.locator('.study-request');
  assert.equal(await link.evaluate(a => a.href), box);
  await link.click();
  await page.waitForURL(box);
  assert.equal(await page.locator('#sc-kind').inputValue(), 'academic');
  assert.equal(await page.locator('#sc-message').inputValue(), '');
  await fits();
}

module.exports = async function checkStudyRoutes(browser, origin) {
  for (const [lang, width] of [['zh', 390], ['en', 1366]]) {
    const home = origin + (lang === 'zh' ? '/zh/' : '/');
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
    page.setDefaultTimeout(10000);
    const fits = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), page.url());
    try {
      await page.goto(home);
      await fits();
      const launch = page.locator('.search-launch');
      const search = page.locator('#search-input');
      const topResult = page.locator('#search-results a').first();
      for (const [zh, en, code, learn, check, chapter] of topics) {
        const item = page.locator('article').filter({ has: page.locator('#question-' + code) });
        const url = await item.locator('h3 a').evaluate(link => link.href);
        assert(url.endsWith('#' + learn));
        assert.equal(await item.locator('.study-options a').last().evaluate(link => link.href), url.split('#')[0] + '#' + check);
        await launch.click();
        await search.fill(lang === 'zh' ? zh : en);
        await topResult.waitFor();
        assert.equal(await topResult.evaluate(link => link.href), url, code);
        await search.press('Enter');
        await page.waitForURL(url);
        assert(await page.locator('#' + learn).isVisible());
        const links = page.locator('.study-step');
        assert.equal(await links.count(), 2);
        await links.first().getByRole('link').click();
        await page.waitForURL(url.split('#')[0] + '#' + check);
        const heading = page.locator('#' + check);
        // Explanations must remain closed until the learner asks for them.
        const details = heading.locator('xpath=following::details[1]');
        assert.equal(await details.getAttribute('open'), null);
        const summary = details.locator('summary');
        await summary.focus();
        await summary.press('Enter');
        assert(await details.evaluate(d => d.open));
        await summary.press('Enter');
        await fits();
        const practice = new URL(await links.last().locator('a').last().getAttribute('href'));
        assert.equal(practice.origin, 'https://paperpick.app');
        assert.equal(practice.searchParams.get('chapters'), chapter);
        assert.equal(practice.searchParams.get('lesson_lang'), lang);
        await links.last().locator('a').first().click();
        await page.waitForURL(url);
        await page.goto(home);
      }

      await page.locator('.study-actions a[href$="/revision/"]').click();
      await page.waitForURL(home + 'revision/');
      await fits();
      const rows = page.locator('.revision-units a.revision-material');
      const units = await page.locator('#study-units').evaluate(el => JSON.parse(el.textContent));
      const exams = await rows.evaluateAll(links => links.map(a => [a.id, a.getAttribute('href')]));
      assert.deepEqual(exams.map(([code]) => code).sort(), Object.keys(units).sort());
      for (const [code, link] of exams) assert.equal(link, units[code].url);
      assert.equal(await page.locator('#PH03 small').count(), 0);
      assert.match(await page.locator('#PH04 small').innerText(), /PH04/);
      const sections = page.locator('.revision-units section');
      const [as, a2] = await sections.evaluateAll(items => items.map(el => el.getBoundingClientRect().toJSON()));
      assert(width < 760 ? as.bottom <= a2.top : as.right <= a2.left, 'AS and A2 must not overlap');
      for (const section of await sections.all()) {
        const dates = await section.locator('time').evaluateAll(times => times.map(t => t.dateTime));
        assert.deepEqual(dates, dates.slice().sort());
      }
      await page.locator('a[href$="#study-questions-heading"]').click();
      await page.waitForURL(home + 'revision/#study-questions-heading');
      const papers = page.locator('.study-options a[href^="https://paperpick.app/"]');
      assert.equal(await papers.count(), topics.length);
      await page.locator('.study-questions a[href$="/questions/"]').click();
      await page.waitForURL(home + 'questions/');
      await fits();
      const questions = await page.evaluate(() => window.siteLanguage.questions);
      assert.equal(await page.locator('.question-row').count(), questions.length);
      await checkDirectory(page, questions, lang);
      await page.locator('.site-nav [data-open-search]').click();
      for (const q of questions) {
        await search.fill(q[lang === 'zh' ? 'zh-CN' : 'en'].question);
        await topResult.waitFor();
        assert.equal(await topResult.evaluate(link => link.href), origin + q.lessons[lang] + '#' + q.learn, q.id);
      }
      await search.fill(lang === 'zh' ? '榴莲香蕉火星人' : 'zjxnoodle qvzkmnonexistent');
      const feedback = page.locator('#search-results a[href*="feedback/?topic=academic"]');
      await feedback.waitFor();
      assert.equal(await topResult.evaluate(link => link.href), home + 'questions/');
      assert.equal(await feedback.evaluate(link => link.href), home + 'student-council/feedback/?topic=academic');
      await checkSuggestion(page, home, questions.find(q => q.id === 'PH03'), lang, fits);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
};
