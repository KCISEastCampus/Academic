// node scripts/test-economics-maps.js [--site-dir=_site]
// The optional destination checks the actual downloads and rendered routes of an existing build.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const destination = process.argv.find(arg => arg.startsWith('--site-dir='));
const site = destination && path.resolve(root, destination.slice('--site-dir='.length));
const read = (base, name) => fs.readFileSync(path.join(base, name), 'utf8');
const course = '/alevel/as-economics/';
const maps = [
  [1, 'the-economic-problem-and-methodology'],
  [2, 'how-markets-work'],
  [3, 'an-introduction-to-production-costs-revenue-and-profit'],
  [4, 'competitive-and-concentrated-markets'],
  [5, 'market-failure-and-government-intervention-in-markets'],
  [7, 'how-the-macroeconomy-works'],
  [8, 'economic-performance'],
  [9, 'macroeconomic-policy']
];
const pdf = n => '/assets/pdf/as-economics-unit-' + n + '.pdf';

// Map 7's worked example is an uncompressed PDF form. Read its printed values,
// keeping the exact fractions until the individual cash flows are displayed.
function checkMultiplierExample(file) {
  const data = file.toString('latin1');
  const start = data.indexOf('(The multiplier in seven steps) Tj');
  assert(start >= 0, 'Missing searchable example in map 7, branch 7.4');
  const example = data.slice(start, data.indexOf('endstream', start));
  assert.match(example, /fixed prices and spare capacity.*no additional taxes or imports/);
  assert.match(example, /MPC = 2\/3 and MPS = 1\/3/);
  assert.doesNotMatch(example, /0\.67|67%|33%/);
  const injection = Number(example.match(/spends an extra \$(\d+) million/)?.[1]);
  assert.equal(injection, 100);
  const amounts = [...example.matchAll(/about \$([\d.]+) million/g)].map(match => match[1]);
  const mpc = 2 / 3;
  const mps = 1 / 3;
  assert.deepEqual(amounts, [mpc, mps, mpc ** 2].map(share => (injection * share).toFixed(2)),
    'Spending, saving and the next round must be rounded only for display');
  const k = 1 / mps;
  assert(example.includes('k = 1/\\(1 - 2/3\\) = ' + k + '.'));
  assert(example.includes('= $' + injection * k + ' million.'));
}

// Embedded subset fonts and a drawn fraction bar make a text search insufficient.
// Recheck both the rendered branch and the author credit before accepting a new binary.
const reviewed = {
  3: '6399a19a81ae6e34161e9e7f44b06e584b0d049aa6e17dd88d577d6a436dd1c6',
  7: '488bd22b066a6bf8f47bf51ac2c93d06f86edc7b9c6063e016168e63e9d5dfe5'
};
const changed = [];
for (const [n] of maps) {
  const file = fs.readFileSync(path.join(site || root, pdf(n)));
  assert.equal(file.subarray(0, 5).toString(), '%PDF-', pdf(n));
  if (n === 7) checkMultiplierExample(file);
  if (reviewed[n] && createHash('sha256').update(file).digest('hex') !== reviewed[n]) changed.push(n);
}
assert.deepEqual(changed, [], 'Unverified PDF revisions. Check map 3 branch 3.5 and map 7 branch 7.4.');

function checkIndex(content, zh, built) {
  const body = content.replaceAll('&gt;', '>').replaceAll('&lt;', '<');
  const marker = id => built ? 'id="' + id + '"' : '#' + id + '}';
  const start = body.indexOf(marker('as-unit-1'));
  const split = body.indexOf(marker('as-unit-2'));
  assert(start >= 0 && split > start, 'AS Unit 1 and 2 shortcut destinations');
  assert(body.includes('Dada Du') && body.includes('9640'));
  assert.doesNotMatch(body, /\bUnits?\s+[3-9]\b|Units 1[–-]5/);
  assert(body.includes('AS Unit 1') && body.includes('AS Unit 2'));
  assert(body.includes(zh ? '8 份英文 PDF 导图' : '8 PDF mind maps'));
  assert.match(body.slice(split), zh ? /§3\.2\.1 宏观经济表现的衡量.*尚无导图/ :
    /no map for §3\.2\.1, the measurement of macroeconomic performance/i);
  const rows = [...body.matchAll(/<span id="(unit-[^"]+)"><\/span><a href="([^"]+)" hreflang="en">([^<]+)<\/a>/g)];
  assert.equal(rows.length, maps.length, 'Eight map rows');
  for (const [index, [n, suffix]] of maps.entries()) {
    const row = rows[index];
    const [, anchor, href, label] = row;
    const id = 'unit-' + n + '-' + suffix;
    assert.equal(anchor, id);
    assert.equal(body.split('id="' + id + '"').length, 2, 'Unique legacy anchor ' + id);
    assert.equal(href, pdf(n), id);
    assert(label.startsWith((zh ? '导图 ' : 'Map ') + n + ' '), label);
    assert(label.includes(n <= 5 ? '§3.1.' + n : '§3.2.' + (n - 5)), label);
    assert(row.index > start && (row.index < split) === (n <= 5), id);
  }
  const profit = body.slice(rows[2].index, rows[3].index);
  const multiplier = body.slice(rows[5].index, rows[6].index);
  assert(profit.includes('3.5') && profit.includes('Q>0'));
  assert(profit.includes('\\frac{\\mathrm{TR}-\\mathrm{TC}}{Q}=\\mathrm{AR}-\\mathrm{AC}'));
  assert(profit.includes('(100-60)/10=4') && profit.includes('10-6=4'));
  assert.match(multiplier, zh ? /没有政府部门的封闭经济/ : /closed economy without government/);
  assert(multiplier.includes('7.4') && multiplier.includes('k=\\frac{1}{1-\\mathrm{MPC}}=\\frac{1}{\\mathrm{MPS}}'));
  assert(multiplier.includes('1/(1-0.8)=1/0.2=5'));
  assert(body.includes('k=1/(0.2+0.1)=10/3') && body.includes('Q=0'));
  assert.equal((body.match(/<details\b/g) || []).length, 2);
  assert.doesNotMatch(body, /<details\b[^>]*\bopen\b/);
}

const subjects = read(root, '_data/subjects.yml').split(/  - id: economics\r?\n/)[1]?.split(/\r?\n  - id:/)[0];
assert(subjects && subjects.includes('path: ' + course));
assert.match(subjects, /scope: .*2 AS units.*8 PDF maps.*§3\.2\.1 missing/);
assert.match(subjects, /scope_zh: .*2 个考试单元.*8 份英文 PDF 导图.*暂缺 §3\.2\.1/);
assert.doesNotMatch(subjects, /Unit 6|English index|英文入口/);

const sources = [];
for (const zh of [false, true]) {
  const prefix = zh ? '/zh' : '';
  const url = prefix + course;
  const source = read(root, url + 'index.md');
  sources.push(source);
  assert(source.includes('permalink: ' + url));
  if (zh) assert(source.includes('translation_of: ' + course));
  checkIndex(source, zh, false);
  if (!site) continue;

  const html = read(site, url + 'index.html');
  checkIndex(html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1], zh, true);
  const target = zh ? course : '/zh' + course;
  assert(html.match(/<a\b[^>]*id="languageSwitch"[^>]*>/)?.[0].includes('href="' + target + '"'), url);
  for (const parent of ['/', '/alevel/']) {
    const directory = read(site, prefix + parent + 'index.html');
    assert(directory.includes('href="' + url + '"'), prefix + parent + ' links to ' + url);
  }
}
const math = source => source.match(/\$\$[^\n]+?\$\$|\$[^$\n]+\$/g);
assert.deepEqual(math(sources[0]), math(sources[1]), 'Matched calculations and conditions');
const prompts = sources.map(text => text.match(/^\d\. .+Explain\.$/gm) || []);
assert.equal(prompts[0].length, 2);
assert.deepEqual(prompts[0], prompts[1], 'Both self-checks retain the English prompt');
console.log('AS Economics passed: both units, eight maps, original anchors, corrected PDFs, multiplier example and bilingual checks' +
  (site ? ', including the local build.' : ' (source files).'));
