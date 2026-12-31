// Run on a Jekyll build, or use --site-dir=... to check an earlier build.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const siteArg = process.argv.find(arg => arg.startsWith('--site-dir='));
const site = path.resolve(__dirname, '..', siteArg?.slice('--site-dir='.length) || '_site');
const read = url => fs.readFileSync(path.join(site, url, 'index.html'), 'utf8');
const base = '/admissions/tmua-esat/';
const landing = read(base);
const groups = [...landing.matchAll(/<section class="tmua-chapter-group"[^>]*>\s*<h3[^>]*>([^<]+)<\/h3>([\s\S]*?)<\/section>/g)];
assert.equal(groups.length, 3);
const redirect = [...landing.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .find(([, body]) => body.includes('location.replace('))[1];

// UAT-UK ESAT specification p.3 and June 2026 mathematics guide p.2.
const visited = new Set();
for (const [heading, prefix, count] of [
  [/ESAT(?: ·)? Mathematics 1/, 'M', 7],
  [/TMUA Paper 1.*ESAT Mathematics 2/, 'MM', 8],
  [/ESAT(?: ·)? Physics/, 'P', 7]
]) {
  const group = groups.find(([, title]) => heading.test(title));
  assert(group, 'Missing module ' + heading + ' in ' + groups.map(([, title]) => title).join(', '));
  const cards = [...group[2].matchAll(/<a class="tmua-chapter-card" href="([^"]+)">\s*<span class="tmua-chapter-card-label">([^<]+)<\/span>\s*<span class="tmua-chapter-card-title">([^<]+)<\/span>/g)];
  assert.deepEqual(cards.map(([, , code]) => code), Array.from({ length: count }, (_, i) => prefix + (i + 1)));
  if (prefix === 'MM') assert.match(group[2], /Mathematics 2[^<]*M1–M7/);
  for (const [, href, code, title] of cards) {
    assert(!visited.has(href), href);
    visited.add(href);
    assert(!title.startsWith(code + '.'), 'Repeated code on card ' + code);
    if (code === 'MM6') assert.match(title, /Differentiation.*求导/);
    const slug = href.split('/').at(-2);
    assert.equal(href, base + slug + '/');
    assert.equal(slug.split('_')[0], code.toLowerCase());
    const chapter = read(href);
    assert(chapter.includes('<div class="chapter" id="' + slug + '">'), href);
    assert(chapter.includes('id="mode-toggle"') && chapter.includes('class="ver-concise"'), href);
    for (const suffix of ['', '_f', '_c']) {
      const hash = '#' + slug + suffix;
      assert(chapter.includes('id="' + hash.slice(1) + '"'));
      let destination;
      vm.runInNewContext(redirect, { location: { hash, search: '?from=notes', replace: url => { destination = url; } } });
      assert.equal(destination, href + '?from=notes' + hash, 'Legacy link for ' + hash);
    }
  }
}
assert.equal(visited.size, 22);
const source = fs.readFileSync(path.join(__dirname, '..', base, 'index.html'), 'utf8');
const slugs = [...source.matchAll(/<div class="chapter" id="([^"]+)">/g)]
  .map(([, slug]) => slug).filter(slug => slug !== 'intro');
assert.deepEqual([...visited], slugs.map(slug => base + slug + '/'), 'Preserve all original chapter paths');
assert(!landing.includes('id="mode-toggle"'), 'Only chapters have a mode switch');
assert.match(landing, /进入章节后[^<]*切换/);
assert(!landing.includes('点击页面上方的切换按钮'));
console.log('TMUA / ESAT index passed: M1–M7, MM1–MM8, P1–P7, 22 chapter controls and fragment redirects.');
