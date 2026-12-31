// Run on Markdown, or pass --site-dir=PATH to check the corresponding Jekyll output.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const dir = process.argv.find(arg => arg.startsWith('--site-dir='))?.slice(11);

function read(route) {
  const file = dir ? path.resolve(root, dir, route, 'index.html') :
    path.join(root, route + (route.endsWith('as-review') ? '.md' : '/index.md'));
  return fs.readFileSync(file, 'utf8').replaceAll('\r', '');
}

const chemistry = read('igcse/chemistry');
assert.match(chemistry, /weighted by isotope abundance.*one twelfth.*carbon-12/);
assert.doesNotMatch(chemistry, /do not conduct \(no overall charge\)|[+−]1 ionic compounds/);
assert.match(chemistry, /24 dm³ mol⁻¹/);
assert.doesNotMatch(chemistry, /amount of reactant used.*=.*amount of product formed/);
assert.equal(chemistry.split('amount consumed or formed').length - 1, 2, 'Mean rate in notes and summary');
assert.match(chemistry, /2 mol of SO₃.*1 mol of O₂.*twice/);

const reference = read('alevel/as-chemistry');
for (const [chapter, start, labels] of [
  [11, 16, ['A•', 'B⁻', 'butan-2-ol', 'ethoxyethane', '2,2-dimethylpropane', 'opposite sides']],
  [12, 3, ['UV', 'X₂', 'butane']]
]) {
  labels.forEach((label, i) => {
    const name = 'C' + chapter + '-img (' + (start + i) + ').png';
    const row = reference.split('\n').find(line => line.includes(name));
    const alt = row?.match(dir ? /alt="([^"]+)"/ : /!\[([^\]]+)\]/)?.[1];
    assert(alt?.includes(label), name + ' must describe the original figure');
  });
}
assert.match(reference, /CH₄ \+ Cl• → •CH₃ \+ HCl[\s\S]*?•CH₃ \+ Cl₂ → CH₃Cl \+ Cl•[\s\S]*?ethane[\s\S]*?C12-img \(4\)/);
assert(reference.includes('/alevel/as-chemistry/alkanes/#chain-check'));

const review = read('zh/alevel/as-chemistry/as-review');
for (const [c, h, o] of [[3, 8, 1], [2, 4, 2]]) {
  const mass = (12 * c + 1.0078 * h + 15.9949 * o).toFixed(4);
  const working = c + ' × 12.0000 + ' + h + ' × 1.0078 + ' + (o === 1 ? '' : o + ' × ') + '15.9949';
  assert(review.split('\n').some(line => line.includes(working) && line.includes(mass)), mass);
}
assert(review.includes('0.1800 ÷ 18.0 = ' + (0.1800 / 18).toFixed(4)));
assert(review.includes('0.2180 ÷ 218.0 = ' + (0.2180 / 218).toFixed(6)));
assert.match(review, /0\.0100 ÷ 0\.001000 = (?:<strong>|\*\*)10/);

const volume = (3.14 * 3 ** 2 * 4) / 3;
assert(read('igcse/mathematics').includes(volume.toFixed(2) + ' cm³ ≈ ' + volume.toFixed(1) + ' cm³'));
console.log('Resource checks passed on ' + (dir || 'Markdown'));
