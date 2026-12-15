#!/usr/bin/env node
// CI semantic/accessible checks over the generated site (static, no browser):
//   1. every generated page has an <h1> (missingH1 = 0);
//   2. every generated page has a non-empty <html lang> (missingLang = 0);
//   3. the text-only accent color tokens in assets/css/variables.css keep the
//      WCAG AA contrast they were chosen for, against the surface they render
//      on (--accent-*-text on --surface, light and dark themes).
// Usage: node scripts/test-semantic-html.js [--site-dir=path]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const siteArg = process.argv.find(arg => arg.startsWith('--site-dir='));
const site = path.resolve(__dirname, '..', siteArg ? siteArg.slice('--site-dir='.length) : '_site');

// ---------- sRGB relative luminance / contrast ratio ----------
function hexToRgb(hex) {
  const m = hex.replace('#', '');
  if (m.length !== 6) throw new Error(`unsupported color: ${hex}`);
  return [0, 2, 4].map(i => parseInt(m.slice(i, i + 2), 16) / 255);
}
function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(fg, bg) {
  const [l1, l2] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (l1 + 0.05) / (l2 + 0.05);
}

// ---------- 1 & 2: h1 and lang across every generated page ----------
const htmlFiles = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else if (e.isFile() && e.name.endsWith('.html')) htmlFiles.push(full);
  }
})(site);

const missingH1 = [];
const missingLang = [];
const splitText = [];
for (const file of htmlFiles) {
  const rel = '/' + path.relative(site, file).replaceAll('\\', '/');
  const html = fs.readFileSync(file, 'utf8');
  const h1 = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)]
    .map(m => m[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (!h1.length) missingH1.push(rel);
  const lang = html.match(/<html\b[^>]*\blang=["']([^"']+)["']/i)?.[1] || '';
  if (!lang) missingLang.push(rel);

  // A bare vertical bar can make kramdown turn a sentence into a
  // headerless, single-row table before MathJax has a chance to render it.
  if (/^\/(?:zh\/)?(?:alevel|igcse)\//.test(rel)) {
    const body = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1] || '';
    assert.doesNotMatch(body, /href="(?:#page=\d+)?"|{{\s*site\.data\.oxfordaqa\./, rel);
    if (rel.endsWith('/a2-mathematics/statistics/hypothesis-testing/index.html')) {
      for (const event of ['X \\ge 8', 'X \\ge 7', 'X = 7']) {
        assert(body.includes('P(' + event + ' \\mid H_0)'), rel + ' missing conditional probability');
      }
    }
    if (rel.endsWith('/a2-further-mathematics/statistics/estimators/index.html')) {
      for (const error of ['\\bar X-\\mu', 'Q_n-\\mu', 'H_n-1/2']) {
        assert(body.includes('\\lvert ' + error + '\\rvert'), rel + ' missing absolute value');
      }
    }
    for (const [table] of body.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)) {
      if (!/<th\b/i.test(table) && (table.match(/<tr\b/gi) || []).length === 1 &&
          (table.match(/<td\b/gi) || []).length > 1) splitText.push(rel);
    }
  }
}

assert.deepEqual(splitText, [], 'Check single-row tables for unescaped formula delimiters or missing headers');
assert.equal(missingH1.length, 0, `pages without an <h1>: ${missingH1.join(', ')}`);
assert.equal(missingLang.length, 0, `pages without <html lang>: ${missingLang.join(', ')}`);
console.log(`semantic-html: ${htmlFiles.length} pages, missingH1=0, missingLang=0`);

// ---------- 3: WCAG contrast of text-accent tokens in variables.css ----------
const cssPath = path.resolve(__dirname, '..', 'assets', 'css', 'variables.css');
const css = fs.readFileSync(cssPath, 'utf8');

// Parse each theme block: selector { ... } keeping the custom properties.
const blocks = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(m => ({
  selectors: m[1].trim(),
  body: m[2],
}));
function tokenFrom(block, name) {
  const re = new RegExp(`--${name}\\s*:\\s*(#[0-9a-fA-F]{6})\\s*;`);
  return block.body.match(re)?.[1]?.toLowerCase() || null;
}

// (theme label, block selector fragment, background token)
const themes = [
  { label: 'light', selector: /:root,\s*html\[data-bs-theme="light"\]/, bgToken: 'surface' },
  { label: 'dark', selector: /html\[data-bs-theme="dark"\]/, bgToken: 'surface' },
];
const textTokens = ['accent-al-text', 'accent-a2-text', 'accent-ig-text', 'accent-page-text', 'info-text'];
const AA = 4.5;

let checked = 0;
for (const theme of themes) {
  const block = blocks.find(b => theme.selector.test(b.selectors));
  assert(block, `variables.css: theme block for ${theme.label} not found`);
  const bg = tokenFrom(block, theme.bgToken);
  assert(bg, `variables.css: --${theme.bgToken} missing in ${theme.label} theme`);
  for (const token of textTokens) {
    const fg = tokenFrom(block, token);
    assert(fg, `variables.css: --${token} missing (or not a #rrggbb literal) in ${theme.label} theme`);
    const ratio = contrast(fg, bg);
    assert(
      ratio >= AA,
      `variables.css: --${token} (${fg}) on --${theme.bgToken} (${bg}) in ${theme.label} theme has contrast ${ratio.toFixed(2)}:1, below WCAG AA ${AA}:1`,
    );
    console.log(`semantic-html: ${theme.label} --${token} ${fg} on ${bg} = ${ratio.toFixed(2)}:1 (AA ok)`);
    checked++;
  }
}
console.log(`semantic-html: ${checked} color-token contrast checks passed (WCAG AA 4.5:1)`);
const sitemap = fs.readFileSync(path.join(site, 'sitemap.xml'), 'utf8');
const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
const uniqueLocations = new Set(locations);
const origin = 'https://academic.kcisec.site';
assert.equal(uniqueLocations.size, locations.length, 'sitemap locations are unique');
for (const route of ['/', '/zh/', '/alevel/as-mathematics/algebra/', '/zh/alevel/as-mathematics/algebra/', '/privacy/', '/zh/privacy/']) {
  const canonical = origin + route;
  assert(uniqueLocations.has(canonical), `sitemap includes ${route}`);
  const page = fs.readFileSync(path.join(site, route, 'index.html'), 'utf8');
  assert(page.includes(`rel="canonical" href="${canonical}"`), `sitemap matches the canonical URL of ${route}`);
}
for (const location of locations) {
  const url = new URL(location);
  assert.equal(url.origin, origin);
  assert(!url.search && !url.hash);
  const filename = path.join(site, decodeURIComponent(url.pathname), url.pathname.endsWith('/') ? 'index.html' : '');
  assert(fs.statSync(filename).isFile(), `sitemap entry exists: ${location}`);
  if (filename.endsWith('.html')) {
    const page = fs.readFileSync(filename, 'utf8');
    assert.doesNotMatch(page, /<meta\b[^>]*(?:http-equiv="refresh"|name="robots"[^>]*content="[^"]*noindex)/i, `sitemap entry can be indexed: ${location}`);
  }
}
assert(!uniqueLocations.has(origin + '/404.html'), 'exclude the error page from sitemap');
assert(fs.readFileSync(path.join(site, 'robots.txt'), 'utf8').split(/\r?\n/).includes(`Sitemap: ${origin}/sitemap.xml`));
console.log(`semantic-html: sitemap and robots.txt verified (${locations.length} locations)`);
console.log('semantic-html: all checks passed');
