// Run with node scripts/test-wide-math.js. Pass --site-dir=_site to check generated HTML too.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const site = process.argv.find(a => a.startsWith('--site-dir='))?.slice(11) || path.join(root, '_site');
const read = file => fs.readFileSync(file, 'utf8');
const lessons = [
  'as-mathematics/differentiation',
  'as-further-mathematics/index',
  'as-further-mathematics/discrete-uniform',
  'as-further-mathematics/geometric-distribution',
  'as-further-mathematics/rational-functions',
  'a2-further-mathematics/index',
  'a2-further-mathematics/statistics/standard-mgfs',
  'a2-mathematics/mechanics/newtons-laws-of-motion'
];
let pages = 0;
for (const prefix of ['', 'zh/']) {
  const paths = lessons.map(name => 'alevel/' + name);
  paths.push('igcse/mathematics/sets-and-probability');
  if (!prefix) paths.push('alevel/fx-cg50/advanced/mechanics/index', 'alevel/fx-cg50/further-mathematics/numerical-calculus/index');
  for (const lesson of paths) {
    const file = prefix + lesson + '.md';
    const source = read(path.join(root, file));
    // Only inline TeX passes through kramdown's escape and smart-quote processing.
    const inline = source.replace(/\$\$[\s\S]*?\$\$/g, '').match(/\$[^$\n]+\$/g) || [];
    for (const tex of inline) {
      assert.doesNotMatch(tex, /(?<!\\)\\[{}]|''/, file + ' unsafe delimiter or double prime in ' + tex);
    }
    const samples = inline.filter(f => /\\lbrace|\\prime\\prime/.test(f));
    if (lesson === 'alevel/as-further-mathematics/index') {
      // Otherwise [km/u] is consumed as the optional alignment argument.
      samples.push(String.raw`\begin{aligned}{}[km/u]&=MTL^{-1}\ne T`);
    }
    assert.ok(samples.length, file + ' missing notation');
    let html;
    if (site) {
      const url = source.match(/^permalink: *(\S+)/m)[1];
      html = read(path.join(site, url, 'index.html')).split('<main id="content-container"')[1].split('</main>')[0]
        .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&').replaceAll('’', "'");
    }
    for (const formula of samples) {
      assert.ok(source.includes(formula), file + ' missing ' + formula);
      if (site) assert.ok(html.includes(formula), file + ' rendered without ' + formula);
    }
    pages++;
  }
}

// The archived example has a linear case as well as two repeated-root levels.
const index = read(path.join(root, 'alevel/as-further-mathematics/index.md'));
for (const [k, x] of [[1, -0.5], [-1, 1], [0.5, -2]]) {
  assert.notEqual(x * (x - 4), 0);
  assert.equal((x*x + 2) / (x*x - 4*x), k);
  if (k !== 1) assert.equal(2*(1-k)*x + 4*k, 0);
}
assert.ok(index.includes('At $k=1$ the equation is linear and gives $x=-1/2$'));
assert.ok(index.includes('$f(1)-f(n+1)$') && index.includes('$f(n+1)-f(1)$'));
console.log('Wide mathematics checks passed for ' + pages + ' pages' + (site ? ' including HTML.' : ' (source).'));
