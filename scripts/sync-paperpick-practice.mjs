// Generate two public summaries from the same mappings. Never copy the bank into Jekyll.
// node scripts/sync-paperpick-practice.mjs --dist <bank dist> --paperpick <paperpick UI> [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import assert from 'node:assert/strict';

const { values } = parseArgs({ options: {
  dist: { type: 'string' }, paperpick: { type: 'string' }, check: { type: 'boolean' }
} });
assert(values.dist && values.paperpick, 'Pass --dist and --paperpick to the local sync script');
const site = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const data = name => JSON.parse(read(join(site, '_data', name + '.json')));
const { examUnits } = await import(pathToFileURL(resolve(values.paperpick, 'units.mjs')));
const topics = data('exam_topics');
const cards = {}, lessons = {}, banks = new Map();
const shortNames = {
  'mathematics-as-integration': '积分',
  'mathematics-a2-integration': '积分方法选择',
  'mathematics-a2-integration-applications': '三角积分与应用',
  'moments': '力矩',
  'physics-as-scalars-and-vectors': '标量与向量',
  'physics-as-emf-and-internal-resistance': '电动势与内阻'
};
function chapterName(topic) {
  const md = join(site, topic.lessons.zh.split('#')[0].slice(1, -1) + '.md');
  const title = read(md).match(/^title:\s*(.+)$/m)?.[1].replace(/^["']|["']$/g, '');
  assert(title, topic.id);
  return shortNames[topic.id] || title.split('：')[0];
}
function fullQuestions(course, unit, codes) {
  if (!banks.has(course)) {
    const folder = course === 'further-math' ? '' : course;
    banks.set(course, JSON.parse(read(join(values.dist, folder, 'data.json'))));
  }
  const bank = banks.get(course), keys = new Set();
  for (const code of codes) {
    // Physics maps to subtopics. Further Maths also has partial subtopic
    // coverage, so use the chapter ledger when the chapter itself exists.
    const source = bank.overall[code] ? bank : bank.subtopics;
    assert.equal(source?.overall[code]?.unit, unit, course + ' ' + code);
    for (const [paper, number, , chapter] of source.ledger) {
      if (chapter !== code) continue;
      const p = bank.papers[paper], key = paper + '|' + number;
      if (p?.unit !== unit || (p.board && p.board !== 'OxfordAQA') || p.session === '样卷') continue;
      if (bank.question_status?.disabled?.[key] || bank.composer.excluded?.[key]) continue;
      const q = bank.composer.questions[key];
      if (q?.qp?.length && q.ms?.length && (q.verified || bank.composer.reviewed)) keys.add(key);
    }
  }
  return keys.size;
}
const keyFor = t => [t.course, t.unit, ...[...(t.chapters || [t.chapter])].sort()].join('/');
const byFilter = Object.groupBy(topics, keyFor);
const names = new Set();
for (const t of topics) {
  const entry = examUnits.find(e => e.course === t.course && e.unit === t.unit);
  assert(entry && !Object.hasOwn(lessons, t.id), t.id);
  const chapters = t.chapters || [t.chapter], zh = chapterName(t);
  const count = fullQuestions(t.course, t.unit, chapters);
  assert(count > 0, 'Inspect empty mapping ' + t.id);
  for (const [lang, title] of [['en', t.title], ['zh', zh]]) {
    const key = [lang, entry.code, title].join('/');
    assert(!names.has(key), 'Choose distinct public lesson names for ' + key);
    names.add(key);
  }
  cards[t.id] = { code: entry.code, zh, count };
  if (byFilter[keyFor(t)].length > 1) cards[t.id].shared = true;
  lessons[t.id] = { code: entry.code, chapters, zh, en: t.title };
}
// Only references already printed as links on the public PH03 lesson are eligible.
const groups = data('ph03_practice');
const refs = new Set(groups.flatMap(group => group.items.map(item => item.ref)));
const multipleChoice = new Set(groups.find(g => g.en === 'Multiple choice').items.map(item => item.ref));
const capacitor = topics.find(t => t.chapter === 'U3:3.9.1');
for (const f of ['_includes/ph03_practice.html', ...Object.values(capacitor.lessons).map(url => url.slice(1,-1) + '.md')]) {
  for (const m of read(join(site, f)).matchAll(/\b(?:ref|first|second)="(\d{6}-\d+\.\d+)"/g)) refs.add(m[1]);
}
for (const ref of refs) assert.match(ref, /^20\d\d(?:01|06)-[1-9]\d*\.[1-9]\d*$/);
function save(path, object) {
  const body = JSON.stringify(object, null, 2) + '\n';
  if (values.check) assert(read(path) === body, 'Rebuild stale practice labels or counts in ' + path);
  else writeFileSync(path, body);
}
save(join(site, '_data/paperpick_practice.json'), cards);
save(join(values.paperpick, 'content/academic-practice.json'), { lessons, parts: Object.fromEntries([...refs].sort().map(ref => {
  const question = ref.split('-')[1];
  return [ref, 'Q' + (multipleChoice.has(ref) ? question.split('.')[0] : question)];
})) });
console.log(values.check ? 'Checked' : 'Generated', topics.length, 'bilingual topics and', refs.size, 'PH03 links.');
