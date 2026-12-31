const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const site = path.join(root, '_site');
const versionedAssets = ['/assets/css/student_council.css', '/assets/js/council-portal.js'].map(file => {
  const hash = createHash('sha256').update(fs.readFileSync(path.join(site, file))).digest('hex').slice(0, 16);
  return file + '?v=' + hash;
});
const readPage = url => fs.readFileSync(path.join(site, url, 'index.html'), 'utf8');
const schedule = fs.readFileSync(path.join(root, '_data/council_portal.yml'), 'utf8');
const finalSession = [...schedule.matchAll(/^\s+ends_at:\s*"([^"]+)"/gm)].at(-1)[1];
const searchIndex = JSON.parse(fs.readFileSync(path.join(site, 'assets/search.json'), 'utf8'));
const matches = (html, regex) => [...html.matchAll(regex)].map(match => match[1].trim());
const routes = ['', 'events/', 'feedback/', 'members/', 'alumni/', 'news/', 'news/recruitment/', 'news/logo-announcement/', 'news/events-260417/'];
const expectedNames = [
  'Eric Shi', 'James Wang', 'Leo Xie', 'Kathy Yue', 'Dada Du', 'Blanch Wang', 'Katniss Zhang', 'Rose Yang',
  'Jason Jiang', 'Henry Zhang', 'Alisa Liu', 'Jimmy Tang', 'Kevin Du', 'Mark Lin', 'Yoky Guo', 'Lucy Yang', 'Liberty Gong', 'Kevin Liu',
  'Marcia Ma', 'Mable Yang', 'Wendy Wang', 'Yiyi Zeng'
].sort();
const expectedChineseNames = [
  '石洪斌', '王铎', '解徐洺淏', '岳心怡', '杜翼陈', '王睿奇', '章梓彤', '杨月泽',
  '姜嘉鑫', '张梓涵', '刘卿竹', '唐浩宇', '杜艺歌', '林心悦', '郭幼茜', '杨璐欣', '龚曦屔', '刘光卿',
  '马艺涵', '杨依蒙', '汪雨彤', '曾伊依'
].sort();
for (const prefix of ['', '/zh']) {
  const lang = prefix ? 'zh-CN' : 'en';
  for (const route of routes) {
    const url = `${prefix}/student-council/${route}`;
    const html = readPage(url);
    assert(html.includes(`<html lang="${lang}">`), `${url}: document language`);
    assert(!html.includes('{{') && !html.includes('{%'), `${url}: fully rendered Liquid`);
    const alternate = `${prefix ? '' : '/zh'}/student-council/${route}`;
    assert(html.includes(`id="languageSwitch" href="${alternate}"`), `${url}: static language switch`);
    assert(html.includes(`hreflang="${prefix ? 'en' : 'zh-CN'}" href="https://academic.kcisec.site${alternate}"`), `${url}: reciprocal language metadata`);
    assert(html.includes(`href="${prefix}/student-council/"`), `${url}: static council navigation`);
    assert.equal((html.match(/<h1\b/g) || []).length, 1, url + ': single title');
    for (const asset of versionedAssets) assert(html.includes(asset), url + ': current asset ' + asset);
    const tabs = html.match(/<nav class="sc-tabs"[\s\S]*?<\/nav>/)[0];
    assert.equal((tabs.match(/aria-current=/g) || []).length, 1, url + ': selected section');
    assert(html.includes('id="search-empty-links"'), url + ': next steps after an empty search');
    const content = html.match(/<main\b[\s\S]*?<\/main>/)[0];
    for (const href of matches(content, /href="([/#][^"]*)"/g)) {
      const link = new URL(href, `https://academic.kcisec.site${url}`);
      if (link.pathname.startsWith('/assets/')) {
        assert(fs.statSync(path.join(site, link.pathname)).isFile(), 'missing linked asset ' + href);
        continue;
      }
      const target = readPage(link.pathname);
      if (link.hash) assert(target.includes(`id="${decodeURIComponent(link.hash.slice(1))}"`), `${url}: tag/heading destination ${href}`);
    }
  }
  const home = readPage(prefix + '/student-council/');
  const events = readPage(prefix + '/student-council/events/');
  const entry = searchIndex.find(item => item.url === prefix + '/student-council/events/');
  assert(entry && entry.lang === lang && entry.title.includes('Academic Forum') && entry.section, lang + ': fallback search');
  if (prefix) assert(entry.title.includes('午间答疑'));
  assert.equal(entry.content, entry.description, 'fallback must not index outdated participation instructions');
  for (const route of ['/', '/questions/', '/revision/', '/student-council/', '/student-council/events/']) {
    const html = readPage(prefix + route);
    assert.equal((html.match(/src="\/assets\/js\/forum\.js\?v=/g) || []).length, 1, prefix + route);
    assert(html.includes('data-finish="' + finalSession + '"'), prefix + route);
    assert(html.includes('data-forum-show="ended'), prefix + route);
  }
  for (const html of [home, events]) {
    const survey = 'https://academic.kcisec.site/academic-forum/' + (prefix ? '' : '?lang=en');
    assert(html.includes('data-ask href="' + survey + '" hidden'), lang + ': correct public survey');
    assert(html.includes('data-status-url="/academic-forum/api/state"'));
    assert(!/data-recap href="\s*"/.test(html), lang + ': empty recap must not replace the active survey');
    assert(html.includes('data-pagefind-body'));
    assert(!html.includes('academic-forum/admin'));
  }
  assert(home.includes('href="' + prefix + '/student-council/feedback/"'));
  for (const shortcut of ['alevel', 'questions', 'revision', 'timetable']) {
    assert(home.includes('href="' + prefix + '/' + shortcut + '/"'), 'localized council shortcut ' + shortcut);
  }
  assert(home.includes('class="sc-welcome"') && !events.includes('class="sc-welcome"'));
  assert.equal(home.match(/<h1>(.*?)<\/h1>/)[1].replace(/<[^>]*>/g, ''), prefix ? 'A-level 学生会' : 'A-level Student Council');
  assert.equal(home.match(/class="sc-facts">([\s\S]+?)<\/div>/)[1], events.match(/class="sc-facts">([\s\S]+?)<\/div>/)[1]);
  assert(events.includes('id="past-events"'));
  assert(events.includes('id="schedule"') && events.includes('11:30') && events.includes('11:42'));
  assert(readPage(prefix + '/student-council/feedback/').includes('data-box hidden'));
  const members = readPage(`${prefix}/student-council/members/`);
  const names = [
    ...matches(members, new RegExp(`class="name" lang="${lang}">([^<]+)<`, 'g')),
    ...matches(members, new RegExp(`class="members-page-leader"><span>[^<]+<\\/span> <span lang="${lang}">([^<]+)<`, 'g'))
  ].sort();
  assert.deepEqual(names, prefix ? expectedChineseNames : expectedNames, `${lang}: exact localized roster`);
  const counts = matches(members, /class="members-page-card-subtitle">(\d+) [^<]+</g).map(Number);
  assert.deepEqual(counts, [9, 10, 3], `${lang}: counts include leaders`);
  assert.deepEqual(matches(members, /class="value">([^<]+)</g), ['22', '3']);
  const alumni = readPage(`${prefix}/student-council/alumni/`);
  assert.deepEqual(matches(alumni, /class="value">([^<]+)</g), ['2025-2026', '17', '5', '9'], `${lang}: historical statistics`);
  assert.equal((alumni.match(/class="grade-badge graduated"/g) || []).length, 5, `${lang}: graduation status remains intact`);
  assert(alumni.includes('谢秦一') && alumni.includes('钱俊希') && alumni.includes('11I'), `${lang}: historical records preserved`);
  const expectedExecutives = prefix ? ['石洪斌', '马艺涵', '姜嘉鑫'] : ['Eric Shi', 'Marcia Ma', 'Jason Jiang'];
  assert.deepEqual(matches(alumni, new RegExp(`class="executive-name"><span lang="${lang}">([^<]+)<`, 'g')), expectedExecutives, `${lang}: alumni executive names`);
  assert.deepEqual(matches(readPage(`${prefix}/student-council/`), new RegExp(`class="member-name"><span lang="${lang}">([^<]+)<`, 'g')), expectedExecutives, `${lang}: current executive names`);
  for (const route of ['', 'news/']) {
    const html = readPage(`${prefix}/student-council/${route}`);
    const urls = matches(html, route ? /class="news-title"[^>]*>\s*<a href="([^"]+)"/g : /<a href="([^"]+)" class="news-item"/g);
    assert.equal(urls.length, 3, `${lang}: three news entries`);
    assert.equal(new Set(urls).size, 3, `${lang}: no bilingual duplicates`);
    assert(urls.every(url => url.startsWith(`${prefix}/student-council/news/`)), `${lang}: news list language`);
    assert.deepEqual(matches(html, new RegExp(`class="news-author"><i[^>]*><\\/i> <span lang="${lang}">([^<]+)<`, 'g')), Array(3).fill(expectedExecutives[0]), `${lang}: news author names`);
  }
  for (const route of routes.filter(route => route.startsWith('news/') && route !== 'news/')) {
    const html = readPage(`${prefix}/student-council/${route}`);
    assert(html.includes(`class="post-author" lang="${lang}">${expectedExecutives[0]}</span>`), `${lang}: article author name`);
    const content = html.match(/<article class="post-content">([\s\S]*?)<\/article>/)[1];
    const anchor = prefix ? matches(content, /<span id="([^"]+)"><\/span>/g) : [];
    if (prefix) {
      assert.equal(anchor.length, 1, 'English heading alias remains reachable on the Chinese page');
      assert(readPage(`/student-council/${route}`).includes(`id="${anchor[0]}"`));
      assert(!content.includes('Note: This news') && !content.includes('Event Photo'), `${route}: Chinese article and image descriptions`);
    } else {
      assert(!content.includes('Click Here') && !/[\u4e00-\u9fff]/.test(content), route + ': English body opens directly');
    }
    assert(!/<h1\b/.test(content) && /<p>/.test(content), route + ': substantive single-language article');
    assert(!/alt="(?:Event Photo|活动现场照片) \d/.test(content), route + ': descriptive photo labels');
    const images = matches(content, /<img src="(\/assets\/img\/council\/gallery\/[^"]+)"/g);
    assert.equal(images.length, route.includes('260417') ? 6 : route.includes('recruitment') ? 2 : 0);
    assert.equal(images.length, (content.match(/<figcaption/g) || []).length, route + ': visible photo captions');
    assert.equal(content.includes('<dialog class="sc-viewer"'), images.length > 0);
    if (images.length) {
      assert.equal(matches(content, /<a href="(\/assets\/img\/student-council-news\/[^"]+)"/g).length, images.length);
      for (const control of ['data-original', 'data-close', 'data-next', 'data-prev']) assert(content.includes(control));
    }
    for (const img of images) assert(fs.existsSync(path.join(site, img)), 'missing preview ' + img);
    const inline = matches(html, /<script>([\s\S]*?)<\/script>/g).find(script => script.includes('post-back-button'));
    const tag = html.match(/news\/#(tag-[\w-]+)/)[1];
    for (const [query, referrer, target] of [
      ['', '', null],
      // Switching languages from a home-page story is not an archive visit.
      ['', `https://academic.kcisec.site${prefix ? '' : '/zh'}/student-council/${route}`, null],
      ['?from=news_archive', '', 'news/'],
      ['', `https://academic.kcisec.site${prefix}/student-council/news/`, 'news/'],
      ['?from=news_archive&filter=' + tag, '', 'news/#' + tag],
      ['?from=news_archive&filter=unrelated', '', 'news/'],
      ['?from=events', '', 'events/#past-events']
    ]) {
      const attrs = {};
      const label = {};
      vm.runInNewContext(inline, {
        URL, URLSearchParams,
        window: { location: { search: query } },
        document: { referrer, getElementById: id => id === 'post-back-button' ? { setAttribute: (key, value) => { attrs[key] = value; } } : label }
      });
      if (target) {
        assert.equal(attrs.href, `${prefix}/student-council/${target}`);
        if (target === 'news/') assert.equal(label.textContent, prefix ? '返回全部动态' : 'Back to All News');
        assert(label.textContent);
        assert.equal(attrs['aria-label'], label.textContent);
      } else assert.deepEqual(attrs, {});
    }
  }
}
console.log('Student Council passed: 9 page pairs, 22 names in each language, localized executive and author names, department counts, historical records, unique news lists, anchors and localized return buttons.');
