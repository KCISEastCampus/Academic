// Offline, source only. Run with node scripts/test-wide-science.js.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n');
function task(text, id) {
  const start = text.indexOf('<!-- task:' + id + ' -->');
  const end = text.indexOf('</div>', start);
  assert(start >= 0 && end > start, id);
  return text.slice(start, end);
}
for (const prefix of ['', 'zh/']) {
  const lesson = slug => read(prefix + 'alevel/as-physics/' + slug + '.md');
  const beam = task(lesson('unit-1-review'), 'unit1-2');
  const [prompt, hint, answer] = beam.split('<details markdown="1">');
  assert.match(prompt, /supports A at x = 0 and B at x = 3\.0 m, measured from the left end/);
  assert.match(hint, /which reaction decreases|哪个支持力逐渐减小/);
  assert.doesNotMatch(hint, /other reaction reaches zero|另一支持力降到零|3\.8 m/);
  // Moments about B give the left reaction directly.
  const left = x => (80 * (3 - 2) - 100 * (x - 3)) / 3;
  const limit = 3 + 80 * (3 - 2) / 100;
  assert(left(limit - 0.01) > 0 && left(limit + 0.01) < 0);
  assert(answer.includes('R_A = ' + left(2.4).toFixed(1) + ' N'));
  assert(answer.includes('R_B = ' + (180 - left(2.4)).toFixed(1) + ' N'));
  assert(answer.includes('R_A = 0') && answer.includes('x = ' + limit + ' m'));

  const worked = task(lesson('dc-circuits-and-potential-dividers'), 'divider-worked');
  const rows = [...worked.matchAll(/\\frac\{([\d.]+)\\,\\mathrm\{V\}\}\{(\d+)\\,\\Omega\}=([\d.]+)\\,\\mathrm\{A\}=([\d.]+)\\,\\mathrm\{mA\}/g)]
    .map(m => m.slice(1).map(Number));
  assert.deepEqual(rows.map(([v, r]) => [v, r]), [[4.5, 3000], [4.5, 6000]]);
  for (const [v, r, a, ma] of rows) {
    assert.equal(v / r, a);
    assert.equal(a * 1000, ma);
  }
  assert.equal(rows[0][2], 2 * rows[1][2]);

  const meter = task(lesson('unit-2-review'), 'unit2-2').split('<details markdown="1">')[2];
  const reading = (r, meterR) => 10 / (1 + 3 * (1 / r + 1 / meterR));
  for (const resistance of [2, Infinity]) {
    assert(meter.includes(reading(2, resistance).toFixed(1) + ' V'));
    assert(reading(1, resistance) < reading(2, resistance));
  }
  assert.match(meter, /both readings decrease|读数都下降/);
  const energy = lesson('work-energy-power');
  assert(energy.includes('1000\\,\\mathrm{W}\\times3600\\,\\mathrm{s}=3.6\\times10^6\\,\\mathrm{J}'));
  const power = task(energy, 'energy-power');
  assert(power.includes(120 * 2 * 3600 + '\\,\\mathrm{J}'));
  assert(power.includes((120 * 2 / 1000).toFixed(3) + '\\,\\mathrm{kW\\,h}'));
  const section = read(prefix + 'igcse/physics/index.md').split('id="-64-the-motor-effect--65-energy-transfer"')[1].split('<h3')[0];
  assert.match(section, /E = P \\times t.*\bW\b.*\bs\b.*\bJ\b.*\bkW\b.*\bh\b.*kWh/);
}
console.log('PASS: bilingual support limit, divider currents, meter loading and energy units');
