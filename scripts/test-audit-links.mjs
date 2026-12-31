import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const audit = fileURLToPath(new URL('./audit-links.mjs', import.meta.url));
function site(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'academic-links-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return {
    write(name, html) {
      const file = path.join(dir, name);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, html);
    },
    check(code, script = audit) {
      const run = spawnSync(process.execPath, [script, '--site-dir=' + dir], { encoding: 'utf8' });
      assert.equal(run.status, code, run.stderr + run.stdout);
      return JSON.parse(run.stdout);
    },
  };
}

test('same-page, translated and encoded links resolve against the target file', t => {
  const s = site(t);
  s.write('index.html', `
    <h1 id='第一章'>Demo</h1><a name="old"></a><a id="a&amp;b"></a>
    <a href="#第一章"></a><a href="#%E7%AC%AC%E4%B8%80%E7%AB%A0"></a>
    <a href="?mode=1#old"></a><a href="#a%26b"></a>
    <a href="/zh/%E8%AF%BE/?v=3#part%2F2"></a><a href="zh/课#part%2F2"></a>
    <a href="https://academic.kcisec.site/zh/课/index.html#part%2F2"></a>
    <a href="other#A%23B"></a><a href="#old:~:text=Demo"></a>
    <a href="#"></a><a href="#top"></a><a href="#:~:text=Demo"></a>
    <a href="notes.pdf#page=2"></a><a href="https://external.invalid/#nothing"></a>
    <!-- <a href="#ignored"></a> --><script>let a = '<a href="#ignored">';</script>`);
  s.write('other.html', '<a NAME="A&#35;B"></a>');
  s.write('zh/课/index.html', '<h2 ID=part/2></h2><a href="../../#old"></a>');
  s.write('notes.pdf', '');
  s.write('demo#topic.htm', '<a href="#here" id="here"></a>');
  const report = s.check(0);
  assert.equal(report.summary.checkedFragments, 11);
  assert.equal(report.summary.brokenLinkInstances, 0);
});

test('deleted headings and fake attributes fail CI with source and resolved targets', t => {
  const s = site(t);
  s.write('index.html', `
    <h1 id="only-here">Demo</h1><input name="deleted"><p data-id="deleted"></p>
    <!-- <div id="deleted"></div> --><script>let s = '<a name="deleted">';</script>
    <a href="#deleted"></a><a href="/zh/lesson/#only-here"></a>
    <a href="/zh/lesson/?a=1&amp;b=2#%E5%B7%B2%E5%88%A0"></a><a href="/missing/#gone"></a>`);
  s.write('zh/lesson/index.html', '<a href="#bad%ZZ"></a><h2 id="kept"></h2>');
  const { summary, issues } = s.check(1);
  assert.equal(summary.brokenFragmentInstances, 4);
  assert.equal(summary.brokenLinkInstances, 5);
  const home = issues.find(x => x.rel === '/index.html');
  assert.deepEqual(home.missingFragments.map(x => [x.target, x.id]), [
    ['/index.html', 'deleted'], ['/zh/lesson/index.html', 'only-here'], ['/zh/lesson/index.html', '已删'],
  ]);
  assert(issues.find(x => x.rel === '/zh/lesson/index.html').broken.includes('#bad%ZZ'));
});

test('the separate survey landing page does not mask missing paths or anchors', t => {
  const s = site(t);
  s.write('index.html', '<a href="https://academic.kcisec.site/academic-forum/?lang=en"></a><a href="/academic-forum/"></a>');
  s.check(0);
  s.write('index.html', '<a href="/academic-forum/missing/"></a><a href="/academic-forum/#gone"></a><a href="/academic-forum-old/"></a>');
  assert.equal(s.check(1).summary.brokenLinkInstances, 3);
  s.write('academic-forum/index.html', '<h1 id="entry">Demo</h1>');
  assert.equal(s.check(1).summary.brokenFragmentInstances, 1);
});

test('generated TOC targets require the generator, a real heading and the matching index', t => {
  const s = site(t);
  s.write('assets/js/toc_generator.js', '');
  const body = `<div class="toc-content"></div>
    <main id="content-container" data-toc-headings="h2, h3"><h1>Skip</h1><h2 id="kept"></h2><h3>Next</h3></main>
    <h3>Outside</h3><a href="#toc-heading-1"></a>`;
  const loader = '<script src="/assets/js/toc_generator.js?v=1"></script>';
  s.write('index.html', loader + body);
  s.check(0);
  s.write('index.html', loader + body + '<a href="#toc-heading-0"></a><a href="#toc-heading-2"></a>');
  s.write('no-script.html', body);
  assert.equal(s.check(1).summary.brokenFragmentInstances, 3);
});

test('image audit reads actual attributes, ignoring scripts, templates and quoted markup', t => {
  const s = site(t);
  s.write('index.html', `<script>let f = '<img src="not-an-image">'</script>
    <!-- <img> --><template><img></template><p title='<img>'></p>
    <img alt="" title=">"><img data-alt="not an alt"><IMG title=">" ALT='diagram'>`);
  const { summary, pagesWithMissingAlt } = s.check(0);
  assert.equal(summary.imagesMissingAlt, 1);
  assert.equal(summary.imagesEmptyAlt, 1);
  assert.deepEqual(pagesWithMissingAlt[0].samples, ['<img data-alt="not an alt">']);
});

test('dimension and alt audits parse the same image tags and actual attributes', t => {
  const s = site(t);
  s.write('index.html', `<script>const text = '<img>'</script>
    <!-- <img> --><template><img></template><p title='<img>'></p>
    <img title="> size" ALT="sized" WIDTH="20" HEIGHT="10">
    <img data-width="20" height="10" alt="missing width">
    <img width="20" title="height=30" alt="missing height">`);
  const { summary, top } = s.check(0, fileURLToPath(new URL('./audit-images.mjs', import.meta.url)));
  assert.equal(summary.totalNoDims, 2);
  assert.equal(top[0].total, 3);
  assert.match(top[0].samples[0], /missing width/);
  assert.match(top[0].samples[1], /missing height/);
});
