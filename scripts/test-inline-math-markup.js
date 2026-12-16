// Check the generated HTML. Markdown can turn subscripts into emphasis before MathJax runs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const site = path.join(__dirname, '..', '_site');
const read = slug => fs.readFileSync(path.join(site, slug, 'index.html'), 'utf8');
const courses = [
  'alevel/as-further-mathematics',
  'alevel/as-further-mathematics/relative-motion',
  'alevel/as-physics/radiation-and-safety',
  'alevel/as-chemistry'
];
for (const prefix of ['', 'zh/']) {
  for (const course of courses) {
    const slug = prefix + course;
    const html = read(slug);
    for (const match of html.matchAll(/(?<!\\)\$[^$\n]*\$/g)) {
      assert.doesNotMatch(match[0], /<\/?(?:em|strong)>/, slug + ': Markdown inside inline math');
    }
    if (course.endsWith('relative-motion')) {
      assert(html.includes(String.raw`$t_{\ast}$`), slug + ': time of closest approach');
    }
    if (course.endsWith('radiation-and-safety')) {
      assert(html.includes(String.raw`{}_{92}^{238}`), slug + ': preserved nuclide subscript');
    }
  }
}
const organic = read('alevel/as-chemistry');
for (const formula of [String.raw`\mathrm{C_{n}H_{2n}}`, String.raw`\mathrm{C_{n}H_{2n+1}OH}`]) {
  assert(organic.includes(formula), 'Group each chemical subscript separately');
}
console.log('Inline math passed for English and Chinese relative motion, radiation and chemistry pages.');
