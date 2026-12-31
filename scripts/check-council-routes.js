const assert = require('node:assert/strict');

// Use the local Jekyll output. Never follow the external survey or send a suggestion.
async function checkForumStates(page, root, schedule) {
  const [cutoff, finish] = schedule;
  assert(Number.isFinite(cutoff) && finish > cutoff);
  const events = root + '/student-council/events/';
  for (const route of ['/', '/revision/', '/questions/', '/student-council/', '/student-council/events/']) {
    const url = root + route;
    const council = route.includes('student-council');
    for (const [at, mode] of [[cutoff - 60000, 'available'], [cutoff, 'closed'], [finish, 'ended'], [finish + 60000, 'published']]) {
      // Inject only a local, nonempty recap link in the publication fixture.
      // Never alter the forum data or leave the loopback origin.
      if (mode === 'published') {
        await page.route(url, async route => {
          const response = await route.fetch();
          const html = await response.text();
          const href = root + '/questions/#fixture';
          const body = council ?
            html.replace(/<a [^>]*\bdata-ask\b/, match => '<a data-recap href="' + href + '">Recap</a>' + match) :
            html.replace(/(<a [^>]*data-forum [^>]*?)href="[^"]+"/, '$1data-recap href="' + href + '"');
          assert(body !== html, 'recap fixture must be installed on ' + url);
          await route.fulfill({response, body});
        }, {times: 1});
      }
      await page.clock.setFixedTime(new Date(at));
      await page.goto(url, {waitUntil: 'domcontentloaded'});
      await page.locator('[data-forum][data-mode="' + mode + '"]').waitFor();
      if (council) {
        assert.equal(await page.locator('[data-ask]').isVisible(), mode === 'available');
        assert.equal(await page.locator('[data-details]').isVisible(), at < finish);
        if (url === events) {
          assert.equal(await page.locator('.sc-prose[data-forum-show~="ended"]').isVisible(), at >= finish);
          assert.equal(await page.locator('.sc-prose[data-forum-show~="available"]').isVisible(), at < finish);
        }
      } else {
        const label = page.locator('[data-forum] span:visible');
        assert((await label.getAttribute('data-forum-show')).split(' ').includes(mode));
        if (mode !== 'published') assert.equal(await page.locator('[data-forum]').evaluate(el => el.href), events);
      }
      assert.equal(await page.locator('[data-recap]:visible').count(), Number(mode === 'published'));
      if (mode === 'published') assert.equal(await page.locator('[data-recap]').getAttribute('href'), root + '/questions/#fixture');
    }
  }
}

module.exports = async function checkCouncilRoutes(browser, origin) {
  assert.equal(new URL(origin).hostname, '127.0.0.1');
  for (const [prefix, width] of [['/zh',390], ['',320]]) {
    const home = origin + prefix + '/student-council/';
    const page = await browser.newPage({ viewport: {width, height:844}, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(8000);
    await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
    await page.route('**/academic-forum/api/state', route => route.fulfill({json:{open:true,mask:15,paused:false}}));
    await page.clock.setFixedTime(new Date('2026-12-26T12:00:00+08:00'));
    const fits = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), page.url());
    try {
      await page.goto(home);
      const published = await page.locator('[data-recap]').count() > 0;
      await page.locator(published ? '[data-recap]' : '[data-ask]').waitFor();
      assert.equal(await page.locator('[data-ask]').isHidden(), published);
      await fits();
      if (published) {
        await page.locator('[data-forum] a[href$="/events/"]').click();
      } else {
        await page.locator('[data-details]').click();
      }
      await page.waitForURL(home + 'events/');
      if (!published) {
        await page.locator('[data-details]').press('Enter');
        await page.waitForURL(home + 'events/#schedule');
        assert(await page.locator('#schedule').evaluate(el => el === document.activeElement));
      }
      await page.locator('#past-events a[href*="/events-260417/"]').click();
      await page.locator('#post-back-button').click();
      await page.waitForURL(home + 'events/#past-events');
      await page.locator('.sc-tabs a[href$="/news/"]').click();
      await page.waitForURL(home + 'news/');
      await page.locator('.sc-filters').waitFor();
      const total = await page.locator('.sc-item').count();
      const eventCount = await page.locator('.sc-item[data-tags~="tag-events"]').count();
      assert(total > eventCount && eventCount > 0);
      await page.locator('#tag-events').press('Space');
      await page.waitForURL(home + 'news/#tag-events');
      assert.equal(await page.locator('.sc-item:visible').count(), eventCount);
      await page.locator('.sc-item:visible .news-title a[href*="/events-260417/"]').press('Enter');
      const photos = page.locator('.sc-gallery figure a');
      await photos.first().press('Enter');
      const viewer = page.locator('.sc-viewer[open]');
      await viewer.waitFor();
      await viewer.locator('img').evaluate(image => image.decode());
      const original = viewer.locator('[data-original]');
      const href = locator => locator.evaluate(link => link.href);
      assert.equal(await href(original), await href(photos.first()));
      await page.keyboard.press('ArrowLeft');
      assert.equal(await href(original), await href(photos.last()));
      await viewer.locator('[data-next]').click();
      assert.equal(await href(original), await href(photos.first()));
      await fits();
      await page.keyboard.press('Escape');
      assert(await photos.first().evaluate(el => el === document.activeElement), 'focus returns to the photo');
      await page.locator('#post-back-button').click();
      await page.waitForURL(home + 'news/#tag-events');
      assert.equal(await page.locator('#tag-events').getAttribute('aria-pressed'), 'true');
      await page.locator('#all').click();
      assert.equal(await page.locator('.sc-item:visible').count(), total);
      await page.goBack();
      await page.locator('#tag-events[aria-pressed="true"]').waitFor();
      assert.equal(await page.locator('.sc-item:visible').count(), eventCount);
      await page.locator('.sc-tabs a[href$="/members/"]').click();
      await page.locator('.sc-jump a[href="#team-publicity"]').press('Enter');
      assert(await page.locator('#team-publicity').evaluate(el => el === document.activeElement));
      await fits();
      // History restoration can change the draft without dispatching an input event.
      await page.route(origin + '/student-council/api/feedback', route =>
        route.request().method() === 'GET' ? route.fulfill({json:{open:true, preview:true}}) : route.abort());
      const box = home + 'feedback/?topic=correction&study=FM03';
      await page.goto(box);
      await page.locator('[data-preview]').waitFor();
      const draft = page.locator('#sc-message');
      await draft.fill('x'.repeat(799));
      assert.equal(await draft.getAttribute('aria-invalid'), 'true');
      await page.locator('[data-lesson-read]').click();
      await page.waitForURL(url => url.href !== box);
      await page.goBack();
      await page.locator('[data-preview]').waitFor();
      const label = await page.locator('[data-label-preview]').innerText();
      const length = (await draft.inputValue()).length + label.length + 1; // newline after the label
      await page.waitForFunction(n => document.querySelector('[data-count]').textContent === n + ' / 800', length);
      assert.equal(await draft.getAttribute('aria-invalid'), String(length > 800));
      if (!published) {
        await page.goto(home);
        const dates = await page.locator('[data-forum]').evaluate(el =>
          [el.dataset.end, el.dataset.finish].map(Date.parse));
        await checkForumStates(page, origin + prefix, dates);
      }
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  }
};
