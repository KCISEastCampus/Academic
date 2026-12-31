// Mathematics audit 43. Source checks and independent calculations, no shared build required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n');
const between = (s, start, stop) => {
  const i = s.indexOf(start), j = s.indexOf(stop, i + start.length);
  assert(i >= 0 && j > i, start + ' ... ' + stop);
  return s.slice(i, j);
};
const close = (x, y) => assert(Math.abs(x - y) < 1e-9, x + ' ≠ ' + y);

// #06. Signed torque r_x F_y - r_y F_x about X, positive anticlockwise.
const angle = 65 * Math.PI / 180, x = -11 * Math.cos(angle), y = 11 * Math.sin(angle);
const wallMoment = x * (40 * 0.4) - y * 40;
const d = -(wallMoment + 3 * 40) / (25 * 9.8 * Math.cos(angle));
close(d, 3.410770837);
const rod = between(read('alevel/fx-cg50/advanced/mechanics/index.md'), '{#ma05-moments}', '{#ma05-centre-of-mass}');
assert(rod.includes('d\\approx' + d.toPrecision(10) + '\\text{ m}'));
assert(rod.includes('墙对杆的摩擦力沿墙向上') && !rod.includes('沿墙向下'));
assert.match(rod, /<svg[\s\S]*?16 N 摩擦力[\s\S]*?顺时针[\s\S]*?<\/svg>/);
assert(rod.includes(String.raw`+16(11\cos(65^\circ))`) && rod.includes('d=' + d.toPrecision(2)));

// #09. Enumerate all pairs so the independent copy and the repeated observation stay distinct.
const support = [-2, -1, 1, 2];
const pairs = support.flatMap(x => support.map(z => [x, z]));
const avg = fn => pairs.reduce((sum, args) => sum + fn(...args), 0) / pairs.length;
for (const [fn, cov, sum, diff] of [
  [(_, z) => z, 0, 5, 5], [x => x*x, 0, 19/4, 19/4], [x => 2*x, 5, 45/2, 5/2]
]) {
  close(avg((x,z) => x * fn(x,z)) - avg(x => x)*avg(fn), cov);
  for (const sign of [1, -1]) {
    const mean = avg((x,z) => x + sign * fn(x,z));
    close(avg((x,z) => (x + sign * fn(x,z) - mean)**2), sign === 1 ? sum : diff);
  }
}
// #09. With independent samples of sizes 4 and 12, changing the statistic
// from a sample mean to the first observation changes the optimal U weight.
const weightU = (varU, varV) => varV / (varU + varV);
close(weightU(12 / 4, 12 / 12), 1/4);
close(weightU(12, 12), 1/2);
for (const prefix of ['', 'zh/']) {
  const summary = read(prefix + 'alevel/a2-mathematics/statistics.md');
  const sum = between(summary, '{#mixed-b}', '</section>');
  assert.doesNotMatch(sum, /Independence is (?:needed|required)|方差直接相加需要独立/i);
  assert(sum.includes('\\operatorname{Cov}(X_1,X_2)=0') && sum.includes('2+2=4') && sum.includes('\\frac12+\\frac12=1'));
  assert.match(sum, prefix ? /零协方差本身就足够/ : /Zero covariance alone suffices/i);
  assert.match(sum, prefix ? /期望相加无需独立/ : /Adding expectations does not require independence/i);
  const crv = read(prefix + 'alevel/a2-mathematics/statistics/continuous-random-variables.md');
  const estimator = read(prefix + 'alevel/a2-further-mathematics/statistics/estimators.md');
  assert(crv.includes('\\pm2ab\\operatorname{Cov}(X,Y)'));
  assert(crv.includes(prefix ? '两两不相关' : 'pairwise uncorrelated'));
  assert(crv.includes('Four independent measurements') && crv.includes('5/2+9/4=19/4'));
  assert(estimator.includes('2a(1-a)\\operatorname{Cov}(U,V)'));
  const pooling = between(estimator, '{#combinations}', '{#practice}');
  assert.match(pooling, prefix ? /U、V 分别是同一总体的两个独立随机样本的样本均值/ : /U and V are sample means of independent samples/);
  for (const term of ['σ²/nᵤ', 'σ²/nᵥ', 'nᵤ/(nᵤ+nᵥ)', 'nᵥ/(nᵤ+nᵥ)']) assert(pooling.includes(term), term);
  assert(estimator.includes('continuous-random-variables/#covariance-check') && crv.includes('{#covariance-check}'));
  assert(!/Independence is (required|needed)|方差规则需要独立性|简化的方差公式需要/.test(crv + estimator));
}

// #29–33: check what a learner sees before opening help as well as the worked answer.
const prompt = (source, id) => between(source, id, '<details');
const stripTask = (source, id) => {
  const task = between(source, '{#' + id + '}', '</div>');
  assert.equal((task.match(/<details\b/g) || []).length, 2, id + ': separate help');
  assert(!/<details\b[^>]*\bopen\b/.test(task));
  return task;
};
const coefficient = Math.cbrt(60 / 18);
const time = 1 + Math.log(90 / 18) / Math.log(coefficient);
close(10 + 18 * coefficient ** (time - 1), 100);
assert.equal(time.toPrecision(3), '5.01');
assert.equal((100 * (coefficient - 1)).toPrecision(3), '49.4');
for (const x of [5 - Math.sqrt(8), 5 + Math.sqrt(8)]) {
  assert(x > 1 && x < 9);
  close(Math.log2(9-x) + Math.log2(x-1), 3);
}
assert.equal(Math.log2(9-5) + Math.log2(5-1), 4);
for (const prefix of ['', 'zh/']) {
  const source = file => read(prefix + file + '.md');
  const density = source('alevel/a2-mathematics/statistics/continuous-random-variables');
  const cdf = between(density, '{#cdf}', '{#quantiles}');
  assert(cdf.includes(prefix ? '在密度 $f$ 连续的点' : 'where the density $f$ is continuous'));
  assert(cdf.includes('F^{\\prime}(1/2)=1') && cdf.includes('f(1/2)=2') && cdf.includes('P(X=1/2)=0'));
  assert(prompt(density, '{#check-cdf}').includes('continuous on each open interval'));
  const linear = source('alevel/as-further-mathematics/linear-combinations');
  // The preceding directions are visible even when all task panels are closed.
  const directions = between(linear, '{#retry}', 'id="retry-1"');
  const links = Array.from(directions.matchAll(/\]\(#([^)]+)\)/g), m => m[1]);
  assert.deepEqual(links.sort(), ['bounds', 'retry-1', 'retry-2', 'retry-3', 'retry-feasibility']);
  for (const id of links) {
    const targets = linear.match(new RegExp('\\{#' + id + '\\}|\\bid="' + id + '"', 'g'));
    assert.equal(targets?.length, 1, prefix + 'linear-combinations/#' + id);
  }
  assert.doesNotMatch(directions, /attainable boundary|boundary example|合法边界|可实现的边界|构造.*边界/i);
  const joint = prompt(linear, 'id="practice-3"');
  assert(joint.includes('comparing a joint probability with the product of its marginals'));
  assert.doesNotMatch(joint, /不能把协方差零|零相关不|不独立|不代表独立|dependent despite/);
  const limits = prompt(linear, 'id="retry-feasibility"');
  const signed = prompt(linear, 'id="retry-2"');
  assert(limits.includes('Could their covariance be 6? Could it be 7?'));
  assert(signed.includes('Explain the sign'));
  assert(!/边界值|越界值|变正|为正/.test(limits + signed));
  const forces = source('alevel/a2-mathematics/mechanics/forces-equilibrium-and-friction');
  const friction = stripTask(forces, 'zero-friction-check');
  const premise = friction.split('<details')[0];
  assert(premise.includes('at rest on a horizontal surface') && !/rough|粗糙/.test(premise));
  assert(friction.includes('0\\le F\\le\\mu R') && friction.includes('F=0'));
  const matrices = source('alevel/as-further-mathematics/matrix-algebra');
  const inputs = prompt(matrices, '{#practice-1}');
  for (const raw of ['1&2&0\\\\-1&0&3', '1&0\\\\0&1\\\\2&-1', '2&1\\\\1&1']) {
    assert(inputs.includes('\\begin{pmatrix}' + raw + '\\end{pmatrix}'));
  }
  assert(!/demonstration|BA=|C\^\{-1\}/.test(inputs));
  assert(prompt(matrices, '{#practice-2}').includes('M=\\begin{pmatrix}'));
  const exp = source('alevel/as-mathematics/exponentials-logarithms');
  const index = source('alevel/as-mathematics/index');
  for (const id of ['mixed-readings', 'later-scores', 'mixed-further', 'later-further']) {
    assert(exp.includes('/' + prefix + 'alevel/as-mathematics/#' + id));
    stripTask(index, id);
  }
  const readings = stripTask(index, 'mixed-readings');
  assert(readings.includes('49.4\\%') && readings.includes('5.01') && readings.includes('Ab^t=-2'));
  const scores = stripTask(index, 'later-scores');
  assert(scores.includes('1<x<9') && scores.includes('5\\pm2\\sqrt2'));
  const lesson = source('igcse/mathematics/differentiation-and-motion');
  assert(lesson.includes('/' + prefix + 'igcse/mathematics/mixed-review/#later-extension'));
  const review = stripTask(source('igcse/mathematics/mixed-review'), 'later-extension');
  assert(!/sign of the gradient|导数符号|x\^3-3x/.test(review.split('<details')[0]));
  assert(review.includes('3x^4-8x^3+7') && review.includes('y&=-12x+14'));
  for (const anchor of ['retry-stationary', 'retry-tangent']) {
    assert(review.includes('/#' + anchor) && lesson.includes('{#' + anchor + '}'));
  }
}
assert(read('alevel/a2-mathematics/statistics.md').includes('where the density $f$ is continuous'));

// #40. The layout supplies H1. Archived material is inside the reference H2.
for (const file of ['alevel/as-further-mathematics/index.md', 'alevel/a2-mathematics/statistics.md']) {
  const archive = read(file).split('{#reference-notes}')[1];
  const levels = [...archive.matchAll(/^(?:(#{1,6}) |<h([1-6])\b)/gm)].map(m => m[1]?.length || Number(m[2]));
  assert.equal(levels[0], 3);
  assert(levels.every((level, i) => level >= 3 && level <= (levels[i-1] || 2) + 1), file);
}
console.log('Mathematics audit: moments, covariance, CDF, independent prompts, reviews and heading levels passed.');
