const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const site = path.join(__dirname, '..', '_site');
const read = url => fs.readFileSync(path.join(site, url, 'index.html'), 'utf8');
const langData = fs.readFileSync(path.join(site, 'assets/js/site-language.js'), 'utf8');
const entries = JSON.parse(langData.match(/"questions": (\[.*\]),/)[1]);
const topics = require('../_data/exam_topics.json');

for (const [lang, root] of [['zh', '/zh/'], ['en', '/']]) {
  const actions = read(root).match(/<nav class="study-actions"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert(!actions.includes('paperpick.app'), root);
  assert.deepEqual([...read(root).matchAll(/<a [^>]*href="https:\/\/paperpick\.app\/\?utm_source=academic&amp;utm_medium=referral&amp;utm_content=([^"]+)"/g)].map(m => m[1]).sort(), ['nav', 'tools'], root);
  const library = read(root + 'questions/');
  const revision = read(root + 'revision/');
  const box = read(root + 'student-council/feedback/');
  assert(library.includes('id="question-filter"'));
  assert(box.includes('value="academic"'));
  assert.equal((box.match(/data-read="/g) || []).length, entries.length);
  assert(read(root + 'student-council/').includes('href="' + root + 'questions/"'));
  const rows = [...library.matchAll(/<article class="question-row" id="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)];
  assert.equal(rows.length, entries.length);
  assert.equal(new Set(rows.map(row => row[1])).size, entries.length);
  assert.equal((revision.match(/class="revision-check"/g) || []).length,
    new Set(entries.filter(q => q.stage !== 'IGCSE').map(q => q.code)).size);
  assert(!revision.match(/id="BL02"[\s\S]*?<\/div>/)[0].includes('revision-check'));
  for (const q of entries) {
    const url = q.lessons[lang];
    const html = read(url);
    const article = rows.find(row => row[1] === q.id)?.[2];
    assert(article, q.id + ': no directory entry');
    assert(article.includes('href="' + url + '#' + q.learn + '"'));
    assert(article.includes('href="' + url + '#' + q.check + '"'));
    assert(read(url.replace(/[^/]+\/$/, '')).includes('href="' + url + '#' + q.learn + '"'), url);
    const steps = [...html.matchAll(/<div class="study-step"[^>]*>([\s\S]*?)<\/div>/g)];
    assert.equal(steps.length, 2, url);
    const start = html.indexOf('id="' + q.learn + '"');
    const test = html.indexOf('id="' + q.check + '"');
    assert(start > 0 && start < steps[0].index && steps[0].index < test && test < steps[1].index, url);
    assert(steps[0][1].includes('href="#' + q.check + '"'));
    assert(steps[1][1].includes('href="#' + q.learn + '"'));
    assert(steps[1][1].includes('href="' + root + 'student-council/feedback/?topic=academic&amp;study=' + q.id + '"'), url);
    assert(box.includes('value="' + q.id + '" data-read="' + url + '#' + q.learn +
      '" data-check="' + url + '#' + q.check + '"'), url);
    const before = html.slice(0, steps[1].index);
    assert.equal(before.split('<details').length, before.split('</details>').length, url);
    const feedback = html.slice(test, steps[1].index);
    assert(feedback.includes('<summary') && !/<details\b[^>]*\bopen\b/i.test(feedback), url);
    if (q.stage !== 'IGCSE') {
      assert(html.includes('data-pagefind-filter="unit[content]" content="' + q.code + '"'), url);
      assert(revision.includes('href="' + url + '#' + q.check + '"'), url);
    }
    if (q.topic) {
      const topic = topics.find(t => t.id === q.topic);
      const target = new URL(article.match(/href="(https:\/\/paperpick\.app\/[^"]+)"/)[1].replaceAll('&amp;', '&'));
      assert.equal(target.searchParams.get('chapters'), topic.chapters?.join(',') || topic.chapter);
      assert.equal(target.searchParams.get('units'), topic.unit);
      assert.equal(target.pathname, '/' + topic.course + '/');
      assert.equal(target.searchParams.get('lesson_topic'), q.topic);
      assert.equal(target.searchParams.get('utm_source'), 'academic');
      assert.equal(target.searchParams.get('utm_medium'), 'referral');
      assert.equal(target.searchParams.get('utm_content'), 'topic');
      assert.equal(target.searchParams.get('lesson_lang'), lang);
      assert(steps[1][1].replaceAll('&amp;', '&').includes(target.href), url);
    } else {
      assert(!article.includes('paperpick.app') && !steps[1][1].includes('paperpick.app'), url);
      assert(steps[1][1].includes(root + 'questions/#' + q.id), url);
    }
  }
  assert(library.includes('href="' + root + 'student-council/feedback/?topic=academic"'));
  assert(read(root + 'igcse/').includes('href="' + root + 'questions/#IGCSE"'));
}
console.log('Bilingual question library, lesson feedback and practice routes passed for ' + entries.length + ' topics.');
