const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/^\uFEFF/, '');
const html = read('admissions/tmua-esat/index.html').replace(/\r\n/g, '\n');

// 1) Protected content must stay byte-for-byte identical to the baseline commit.
const baseline = 'e4641cdb9528adab65c37b1a019792192b8236ce';
const original = execFileSync('git', ['show', `${baseline}:admissions/tmua-esat/index.html`], {
  cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024
}).replace(/\r\n/g, '\n');
for (const pattern of [/<main[^>]*>([\s\S]*?)<\/main>/, /const PROBLEMS = (.*);/, /<footer class="notes-credit">([\s\S]*?)<\/footer>/]) {
  assert(html.match(pattern)[1] === original.match(pattern)[1], 'Protected content must not change: ' + pattern);
}

// 2) Load data maps.
const IMGMAP = JSON.parse(html.match(/const IMGMAP = (.*);/)[1]);
const PROBLEMS = JSON.parse(html.match(/const PROBLEMS = (.*);/)[1]);
const FIGALT = JSON.parse(read('_data/tmua_figure_alt.json'));
const FIGURE_SIZES = JSON.parse(read('_data/tmua_figure_sizes.json'));

// 3) Every FIGALT key must exist in IMGMAP.
for (const key of Object.keys(FIGALT)) {
  assert(Object.prototype.hasOwnProperty.call(IMGMAP, key), `FIGALT key ${key} is not a key of IMGMAP`);
  assert(!/配图\s*$/.test(FIGALT[key]) && FIGALT[key].trim() !== '', `FIGALT[${key}] is empty or templated`);
}

// 4) Build a vm sandbox and load the runtime helpers.
function loadFn(name, endMarker, sandbox) {
  const start = html.indexOf('function ' + name + '(');
  const end = html.indexOf(endMarker);
  assert(start >= 0 && end > start, 'Cannot locate function ' + name);
  const ctx = vm.createContext(sandbox);
  vm.runInContext(html.slice(start, end), ctx);
  return { ctx, fn: vm.runInContext(name, ctx) };
}
const { fn: resolveProblemImages } = loadFn('resolveProblemImages', 'function showProblem(', {
  IMGMAP, FIGALT, FIGURE_SIZES
});

// 5) Reproduce the runtime image HTML for every problem field and assert every
//    rendered <img> ends up with a meaningful (non-empty, non-templated) alt.
const imgRe = /<img\b[^>]*>/g;
const altRe = /\balt\s*=\s*"([^"]*)"/;
function altOf(tag) { const m = tag.match(altRe); return m ? m[1] : null; }
const badAlts = [];
let imgCount = 0;
const coveredMissingKeys = new Set();
const rawMissingKeys = new Set();
for (const p of Object.values(PROBLEMS)) {
  for (const field of ['question', 'solution', 'answer']) {
    const raw = p[field] || '';
    for (const tag of raw.match(imgRe) || []) {
      const key = ((tag.match(/data-fig="([^"]+)"/) || tag.match(/IMGREF:([^"'>\s]+)/) || [])[1] || '').replace(/\\+$/, '');
      if (key && !altOf(tag)) rawMissingKeys.add(key);
    }
    const out = resolveProblemImages(raw, p.title_clean || p.title || '');
    for (const tag of out.match(imgRe) || []) {
      imgCount++;
      const alt = altOf(tag);
      const isQfig = /class="qfig"/.test(tag);
      const bad = alt === null || alt.trim() === '' || /(^|\s)配图\s*$/.test(alt);
      if (bad) badAlts.push({ id: p.id, field, tag: tag.slice(0, 120), alt, isQfig });
      const key = (tag.match(/data-fig="([^"]+)"/) || []).length ? null : null;
    }
  }
}
assert.equal(badAlts.length, 0, 'Rendered problem images without meaningful alt:\n' + JSON.stringify(badAlts.slice(0, 8), null, 2));

// Every image that was missing alt in the raw PROBLEMS data must be a FIGALT key.
for (const key of rawMissingKeys) {
  assert(Object.prototype.hasOwnProperty.call(FIGALT, key), `Runtime-missing key ${key} is not covered by FIGALT`);
  coveredMissingKeys.add(key);
}
assert(coveredMissingKeys.size >= 55, 'Expected at least 55 formerly-missing figure keys, got ' + coveredMissingKeys.size);

// 6) hydrateImgs must fall back to FIGALT when an image has an empty alt, and
//    must not throw when FIGALT is absent (back-compat with test-tmua-presentation).
const { fn: hydrateImgs } = loadFn('hydrateImgs', 'function wrapInlineMath(', {
  IMGMAP, FIGALT, FIGURE_SIZES
});
function makeImg(figKey, altValue) {
  return {
    dataset: { fig: figKey },
    classList: { contains: () => true },
    _alt: altValue,
    getAttribute(name) { return name === 'alt' ? this._alt : null; },
    removeAttribute(name) { assert.equal(name, 'data-fig'); delete this.dataset.fig; },
    set src(v) { this._src = v; }, get src() { return this._src; },
    alt: ''
  };
}
for (const figKey of ['m2_number_p15_1.png', 'mm7_integration_p120_2.png', 'p7_radioactivity_p309_12.png', 'm4_algebra_p158_22.png']) {
  const image = makeImg(figKey, '');
  hydrateImgs({ querySelectorAll: () => [image] });
  assert.equal(image.alt, FIGALT[figKey], `hydrateImgs did not apply FIGALT for ${figKey}`);
  assert(!/配图\s*$/.test(image.alt), `hydrateImgs produced templated alt for ${figKey}: ${image.alt}`);
}
// Back-compat: without FIGALT the function must not throw.
const { fn: hydrateImgsNoMap } = loadFn('hydrateImgs', 'function wrapInlineMath(', { IMGMAP, FIGURE_SIZES });
const legacy = makeImg('m2_number_p15_1.png', '');
hydrateImgsNoMap({ querySelectorAll: () => [legacy] });
assert.equal(legacy.alt, '配图', 'hydrateImgs without FIGALT should keep the legacy fallback');

// 7) Sample: a chapter page that originally had no alt must render with a real
//    description. Pick m2-011 (three formerly bare qfigs) and show the result.
const sampleProblem = PROBLEMS['m2-011'];
assert(sampleProblem, 'Sample problem m2-011 not found');
for (const field of ['question', 'solution', 'answer']) {
  const out = resolveProblemImages(sampleProblem[field] || '', sampleProblem.title_clean);
  for (const tag of out.match(imgRe) || []) {
    const alt = altOf(tag);
    assert(alt && !/配图\s*$/.test(alt), 'Sample rendered img alt invalid: ' + tag);
  }
}
const sampleAlt = altOf(resolveProblemImages(sampleProblem.solution || '', sampleProblem.title_clean).match(/<img\b[^>]*>/)[0]);

console.log(`Passed: protected content unchanged; ${Object.keys(FIGALT).length} FIGALT entries (all valid IMGMAP keys); ` +
  `${imgCount} rendered problem images all carry meaningful alt; ${coveredMissingKeys.size} formerly-missing figure keys covered; ` +
  `hydrateImgs FIGALT fallback + back-compat OK.`);
console.log('Sample (m2-011 solution figure) alt =', sampleAlt);
