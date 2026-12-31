// Local source checks. Run with node scripts/test-physics-audit.js (no site build).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n');
const lesson = (prefix, slug) => read(prefix + 'alevel/a2-physics/' + slug + '.md');
const near = (a, b, tolerance = 1e-9) => assert(Math.abs(a - b) < tolerance, a + ' vs ' + b);
const ratio = Math.sin(Math.PI / 3) / Math.sin(Math.asin(1.6 * Math.sin(Math.PI / 3) / 1.4));
near(ratio, 0.875);
const voltage = cells => 6 * 2.5 / (2.5 + 0.5 / cells);
near(voltage(1), 5);
near(voltage(2), 5.45, 0.005);
const frequency = 0.24 / (2 * Math.PI * 40 * 0.20 * 1.5e-3);
near(frequency, 3.2, 0.05);
for (const prefix of ['', 'zh/']) {
  const ig = read(prefix + 'igcse/physics/index.md');
  assert.equal((ig.match(/\*\*(?:Required practical|必做实验)\*\*/g) || []).length, 5, '9203 §6.2');
  const optics = ig.split('id="-34-reflection--35-refraction"')[1].split('<h2')[0];
  for (const word of prefix ? ['法线', '真空', '空气', '近似', '0.875'] : ['normal', 'vacuum', 'air', 'approximation', '0.875']) {
    assert(optics.includes(word), '9203 refraction: ' + word);
  }
  const cells = read(prefix + 'alevel/as-physics/index.md');
  assert.doesNotMatch(cells, /unless stated|除非题目说明可以忽略，否则计算时应考虑内阻/);
  for (const term of ['r/2', '5.45', '0.25', 'I=0']) assert(cells.includes(term), term);
  const induction = lesson(prefix, 'electromagnetic-induction');
  const q4 = induction.split('{#question-4}')[1].split('<details')[0];
  assert.match(q4, /in the (?:plane of the coil|coil plane) and perpendicular to the field/);
  for (const text of [lesson(prefix, 'quick-reference'), induction.split('{#rotating-coil}')[1].split('## ')[0]]) {
    assert.match(text, prefix ? /转轴.*线圈平面.*垂直/ : /axis.*plane.*perpendicular/);
    assert.match(text, prefix ? /转轴.*平行.*零/ : /axis.*parallel.*zero/);
  }
}

// The spring fit comes from the printed raw readings, not from rounded periods.
const rp4 = read('alevel/as-physics/oscillations-and-resonance.md').split('<!-- task:practical-data -->')[1].split('</details>\n</div>')[0];
const raw = [...rp4.matchAll(/^\| (0\.\d+) \| ([\d.]+) \| ([\d.]+) \| ([\d.]+) \|$/gm)]
  .map(m => m.slice(1).map(Number));
assert.equal(raw.length, 4);
const mean = values => values.reduce((a,b) => a + b, 0) / values.length;
const points = raw.map(([m,...times]) => [m, (mean(times) / 20) ** 2]);
const mx = mean(points.map(([m]) => m)), my = mean(points.map(([,t2]) => t2));
const slope = mean(points.map(([m,t2]) => (m - mx) * (t2 - my))) / mean(points.map(([m]) => (m - mx) ** 2));
const intercept = my - slope * mx;
const endpoints = (points.at(-1)[1] - points[0][1]) / (points.at(-1)[0] - points[0][0]);
near(slope, 1.978225);
near(intercept, 0.000425);
const kFit = 4 * Math.PI ** 2 / slope, kEnd = 4 * Math.PI ** 2 / endpoints;
const percentDifference = (a, b) => 100 * Math.abs(a - b) / mean([a, b]);
const percent = percentDifference(kFit, kEnd);
near(percent, 0.102, 0.0005);
near(percentDifference(Number(kFit.toFixed(1)), Number(kEnd.toFixed(1))), 0.5, 0.005);
for (const prefix of ['', 'zh/']) {
  const spring = read(prefix + 'alevel/as-physics/oscillations-and-resonance.md');
  const fitText = spring.split('<!-- task:practical-data -->')[1].split('</details>\n</div>')[0];
  assert.match(fitText, prefix ? /舍入前.*平均值/ : /unrounded estimates.*their mean/);
  for (const value of [endpoints.toFixed(5), slope.toFixed(6), intercept.toFixed(6), '19.9 N/m', '20.0 N/m',
    kEnd.toFixed(5), kFit.toFixed(5), percent.toFixed(3) + '%', '0.5%']) {
    assert(fitText.includes(value), 'RP4: ' + value);
  }
  for (const [slug, id] of [['progressive-and-stationary-waves','phase-sound'], ['radiation-and-safety','absorber-data']]) {
    const task = read(prefix + 'alevel/as-physics/' + slug + '.md').split('<!-- task:' + id + '-check -->')[1];
    const [original, retry] = task.split('<!-- task:' + id + '-retry -->');
    assert(!original.includes('Retry') && /<\/details>\s*<\/div>\s*<div class="lesson-check" markdown="1">\s*$/.test(original), id);
    assert.match(retry, /^[^<]+\s*<!-- \/task:[^>]+-->\s*<details markdown="1"><summary>(?:Retry feedback|再尝试反馈)<\/summary>/);
  }
}
const rc = lesson('zh/', 'capacitor-charge-and-discharge');
near(470e-6 * 1e4, 4.7);
near(12 / 1e4 * 1e3 / Math.E, 0.44, 0.005);
assert(rc.includes('4.7\\,\\mathrm s') && rc.includes('0.44\\,\\mathrm{mA}'));
for (const text of [rc, lesson('zh/', 'simple-harmonic-motion')]) {
  assert(text.includes('中间计算保留额外位数，最终按题目要求或合适的有效数字舍入'));
}

// Only a visible, independent prompt followed by its own closed feedback counts.
const slugs = fs.readdirSync(path.join(__dirname, '../alevel/a2-physics')).filter(f => f.endsWith('.md')).map(f => f.slice(0,-3));
function retries(text) {
  assert.doesNotMatch(text, /\*\*(?:Retry:|再尝试：)\*\*|(?:and retry|与再尝试)<\/summary>/);
  const matches = [...text.matchAll(/<\/details>\s+\*\*(?:Retry \((?:self-written|adapted)\)|再尝试（(?:自拟题|改编题)）)\*\* ([^\n]+)\n\n<details markdown="1">\n<summary>(?:Retry feedback|再尝试反馈)<\/summary>\n\n([^<]+)<\/details>/g)];
  for (const [, question, feedback] of matches) {
    assert(question.trim() && feedback.trim() && question !== feedback);
    assert(!feedback.includes('**Retry') && !feedback.includes('**再尝试'));
  }
  return matches.map(m => m[1]);
}
let total = 0;
for (const slug of slugs) {
  const en = lesson('', slug), zh = lesson('zh/', slug);
  const prompts = retries(en);
  assert.deepEqual(retries(zh), prompts, slug + ': retry conditions');
  total += prompts.length;
  assert.doesNotMatch(zh, /最后才取整|未取整/);
}
assert.equal(total, 53, 'inspect the individual A2 retry tasks');
const capTask = lesson('', 'capacitance').split('### Question 3:')[1].split('### Question 4:')[0];
assert.doesNotMatch(capTask.split('<summary>Retry feedback')[0], /160\\,/);
assert.match(capTask.split('<summary>Retry feedback')[1], /160\\,/);

// A later visible task can give away a decision even with all answers closed.
for (const prefix of ['', 'zh/']) {
  const visibleTask = (slug, id) => {
    const section = lesson(prefix, slug).split('{#' + id + '}')[1].split(/^#{2,4} /m)[0];
    return section.replace(/<details\b[^>]*>[\s\S]*?<\/details>/g, '');
  };
  const pendulum = visibleTask('simple-harmonic-motion', 'data-pendulum-records');
  assert.doesNotMatch(pendulum, /T\^2.*against measured length|T².*对.*摆长/);
  assert.doesNotMatch(visibleTask('simple-harmonic-motion', 'retry-resonance'), /earlier near-resonance|原先接近共振/);
  assert.doesNotMatch(visibleTask('nuclear-radius', 'question-5'), /higher scale constant|lower density/);
  assert.doesNotMatch(visibleTask('transformers-and-power-transmission', 'question-2'), /laminat|叠片/i);
}

// Hide every solution and figure. Reconstruct the graph values from the visible samples.
function samples(slug, coverage) {
  const paired = ['', 'zh/'].map(prefix => {
    const visible = lesson(prefix, slug).replace(/<details\b[^>]*>[\s\S]*?<\/details>|<img\b[^>]*>/g,'');
    const [before, after] = visible.split('**Graph samples**');
    if (coverage) {
      const prompt = before.split(/^#{2,3} /m).at(-1);
      assert(prompt.includes(coverage.en), slug + ': missing sampling condition in English task');
      if (prefix) assert(prompt.includes(coverage.zh), slug + ': missing Chinese sampling condition');
    }
    const table = after?.split('\n\n')[1];
    assert(table, slug + ': graph data missing outside closed answers');
    return table;
  });
  assert.equal(paired[0], paired[1], slug + ': bilingual units, states and values');
  return paired[0].split('\n').slice(2).map(line => line.split('|').slice(1, -1).map(s => {
    const value = s.trim().replace('−','-');
    return Number.isNaN(Number(value)) ? value : Number(value);
  }));
}
const capacitor = samples('capacitance');
assert.deepEqual(capacitor.filter(([, , label]) => label === 'A' || label === 'B'), [[15,3,'B'],[40,8,'A']]);
for (const [q,v] of capacitor) near(q, 5 * v);
// Both frequencies give the printed readings. Only one includes every crossing.
const shm = samples('simple-harmonic-motion', {
  en: 'every turning point and zero crossing in the interval',
  zh: '全部转折点和过零点'
});
const zeroes = shm.filter(([,x]) => x === 0).map(([t]) => t);
assert.deepEqual(zeroes, [0, 0.4, 0.8, 1.2, 1.6]);
const turns = shm.filter(([,x]) => Math.abs(x) === 30);
assert.deepEqual(turns, [[0.2,30],[0.6,-30],[1,30],[1.4,-30]]);
const period = turns[2][0] - turns[0][0];
near(period, 0.8);
const crossings = f => 1 + Math.round(2 * f * zeroes.at(-1));
for (const f of [1 / period, 11.25]) {
  for (const [t,x] of shm) near(x, 30 * Math.sin(2 * Math.PI * f * t), 0.051);
}
assert.equal(crossings(1 / period), zeroes.length);
assert.equal(crossings(11.25), 37);
near(-((2 * Math.PI / period) ** 2) * turns[0][1] / 1000, -1.85, 0.005);
for (const [t,totalRate,logRate] of samples('radioactive-decay')) {
  const net = 24 * 2 ** (-t/50);
  near(totalRate, 4 + net, 0.0051);
  near(logRate, Math.log(net), 0.0051);
}
const scope = samples('alternating-current', {
  en: 'every peak, trough and zero crossing in the displayed interval',
  zh: '全部波峰、波谷和过零点'
});
assert.deepEqual(scope.map(([x]) => x), [0,1,2,3,4,5,6,7,8]);
for (const [x,y] of scope) near(y, 2.5 * Math.sin(Math.PI*x/2));
assert.deepEqual(samples('electromagnetic-induction'), [[0,0],[0.2,0.06],[0.5,0.06],[0.6,0]]);
for (const [slug, atP, model, tolerance] of [
  ['electric-fields', 0.2, r => -35.96/r, 0.051],
  ['gravitational-fields-and-satellites', 0.6, x => -2.4679 * (1/x + 4/(3-x)), 0.00051],
  ['capacitor-charge-and-discharge', 10, t => 100*Math.exp(-t/10), 0.0051]
]) {
  const rows = samples(slug);
  for (const [x,y] of rows) near(y, model(x), tolerance);
  const i = rows.findIndex(([, , label]) => label === 'P');
  assert(i > 0 && i < rows.length-1 && rows[i][0] === atP, slug + ': readings on both sides of P');
}
// Use the same precision as the reading at P and round only the final answers.
const readings = samples('capacitor-charge-and-discharge');
const charge = readings.find(([, , label]) => label === 'P')[1];
const remaining = readings.find(([t]) => t === 20)[1];
near(charge / 20, 1.8395);
near(remaining, 100 * Math.exp(-2), 0.005);
for (const prefix of ['', 'zh/']) {
  const discharge = lesson(prefix, 'capacitor-charge-and-discharge');
  const voltageLine = discharge.split('\n').find(line => line.startsWith('$$V_C(10)'));
  assert(voltageLine.includes('\\frac{' + charge + '\\,\\mathrm{\\mu C}}{20\\,\\mathrm{\\mu F}}'));
  assert.match(voltageLine, /=1\.8395\\,\\mathrm V\\approx\\boxed\{1\.8\\,\\mathrm V\}/);
  const chargeLine = discharge.split('\n').find(line => line.startsWith('$$Q(20)'));
  assert(chargeLine.includes('100e^{-2}') && chargeLine.includes('\\approx' + remaining + '\\,'));
  assert(chargeLine.includes('\\boxed{14\\,\\mathrm{\\mu C}}'));
}

// The visible labels in the lesson and its outline must not give the answer.
// Keep the original fragment identifiers so that saved links still work.
const navigation = [
  ['simple-harmonic-motion', 'question-2-starting-at-equilibrium', /equilibrium|平衡位置/i],
  ['capacitor-charge-and-discharge', 'question-2-voltage-halves-twice', /halv|twice|减半|两次/i],
  ['capacitor-charge-and-discharge', 'question-5-the-voltmeter-changes-the-circuit', /changes|改变/i],
  ['capacitor-charge-and-discharge', 'question-7-current-readings-and-charge-lost', /lost|流失/i],
  ['electric-fields', 'question-3-zero-potential-between-unlike-charges', /zero potential|零电势/i],
  ['gravitational-fields-and-satellites', 'question-7-when-earths-field-is-not-enough', /not enough|不够/i],
  ['nuclear-radius', 'question-2', /stop|仍有动能/i],
  ['mass-and-binding-energy', 'question-3', /graph heights|图高/i],
  ['radioactive-decay', 'question-3', /is a rate|是一个速率/i]
];
for (const prefix of ['', 'zh/']) {
  for (const [slug, id, spoiler] of navigation) {
    const headings = [...lesson(prefix, slug).matchAll(/^### (.+?) \{#([^}]+)\}$/gm)];
    const labels = headings.filter(m => m[2] === id).map(m => m[1]);
    assert.equal(labels.length, 1, prefix + slug + ': preserve #' + id);
    assert.doesNotMatch(labels[0], spoiler, prefix + slug + ': outline reveals the answer');
  }
  const jumps = lesson(prefix, 'thermal-physics').split('\n').filter(line => /\[(?:Question|练习) 6\]\(#question-6\)/.test(line));
  assert(jumps.length, 'thermal physics: preserve Q6 link');
  for (const jump of jumps) {
    assert.doesNotMatch(jump, /these values are used|图中数据用于|sign reverses|符号.*(?:反转|相反|反过来)|变号/i);
  }
}
console.log('PASS: physics conditions, RP4 fit and precision, 53 bilingual A2 retries, two AS retries, eight graph sample sets and practice navigation.');
