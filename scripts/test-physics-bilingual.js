// Run after Jekyll build: preserve equations, English prompts and language-switch anchors.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ph03 = ['circular-motion', 'simple-harmonic-motion', 'gravitational-fields-and-satellites', 'electric-fields', 'capacitance', 'capacitor-charge-and-discharge', 'radioactive-decay', 'magnetic-fields-and-moving-charges', 'electromagnetic-induction', 'alternating-current', 'transformers-and-power-transmission'];
const ph04 = ['thermal-physics', 'nuclear-radius', 'mass-and-binding-energy'];
const slugs = ['index', ...ph03, 'quick-reference', ...ph04];
const math = /\$\$[\s\S]*?\$\$|\$[^$\n]+\$/g;
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const ids = html => [...html.matchAll(/<h[1-6]\b[^>]*id="([^"]+)"/g)].map(m => m[1]);
// Source labels can be translated; the English task and supplied data must stay identical.
const promptText = text => text.trim().replace(/^\*{1,2}(?:Adapted|Self-written|Further application|改编|自拟题|拓展应用)[^\n]*?\*{1,2}\s*/, '').replace(/<img\b[^>]*>\s*/g, '').trim();
for (const slug of slugs) {
  const url = '/alevel/a2-physics/' + (slug === 'index' ? '' : slug + '/');
  const en = read(`alevel/a2-physics/${slug}.md`), zh = read(`zh/alevel/a2-physics/${slug}.md`);
  const enHtml = read(path.join('_site', url, 'index.html')), zhHtml = read(path.join('_site', '/zh' + url, 'index.html'));
  assert(zh.includes(`translation_of: ${url}\n`), slug + ': counterpart metadata');
  assert.match(zhHtml, /<html[^>]*lang="zh-CN"/);
  assert.match(zhHtml, /hreflang="en"/); assert.match(enHtml, /hreflang="zh-CN"/);
  assert(zhHtml.includes(`href="${url}"`) && enHtml.includes(`href="/zh${url}"`), slug + ': language switches');
  if (slug === 'index') {
    const bookmarks = html => Array.from(html.matchAll(/<span id="([^"]+)"/g), m => m[1]);
    assert.deepEqual(bookmarks(zhHtml), bookmarks(enHtml), "Preserve PH03 bookmarks across languages");
    const links = html => Array.from(html.matchAll(/<a\b[^>]*href="([^"]+)"/g), m => m[1]);
    for (const [html, prefix] of [[enHtml, ''], [zhHtml, '/zh']]) {
      const course = prefix + url;
      const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
      const shortcuts = main.split('<h2')[0].match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/);
      assert(shortcuts, course + ': shortcuts before lesson lists');
      assert.deepEqual(links(shortcuts[1]), [course + ph03[0] + '/', '#ph04-thermal-physics', course + 'quick-reference/']);
      assert.deepEqual(ids(main), ['start-learning', 'ph03-topics', 'ph04-thermal-physics', 'course-reference']);
      assert(main.includes(`href="${prefix}/alevel/as-physics/"`), course + ': localized prerequisites');
      for (const [id, lessons] of [['start-learning', ph03], ['ph04-thermal-physics', ph04]]) {
        const section = main.split(`id="${id}"`)[1].split('<h2')[0];
        const list = section.match(/<ol\b[^>]*>([\s\S]*?)<\/ol>/);
        assert(list, course + id + ': ordered lessons');
        assert.deepEqual(links(list[1]), lessons.map(name => course + name + '/'), course + id + ': lesson route');
      }
    }
  }
  assert.deepEqual(zh.match(math), en.match(math), slug + ': formulas');
  assert.deepEqual(ids(zhHtml), ids(enHtml), slug + ': heading anchors');
  // A retry stays readable when both its parent solution and its own feedback are closed.
  const retryCount = (en.match(/^\*\*Retry \((?:self-written|adapted)\)\*\* /gm) || []).length;
  for (const html of [enHtml, zhHtml]) {
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
    const pairs = main.match(/<\/details>\s*<p><strong>(?:Retry \((?:self-written|adapted)\)|再尝试（(?:自拟题|改编题)）)<\/strong> [^<]+<\/p>\s*<details>\s*<summary>(?:Retry feedback|再尝试反馈)<\/summary>/g);
    assert.equal((pairs || []).length, retryCount, slug + ': each visible retry has its own closed feedback');
    const visible = main.replace(/<details\b[^>]*>[\s\S]*?<\/details>|<img\b[^>]*>/g, '');
    assert.equal((visible.match(/<strong>(?:Retry \((?:self-written|adapted)\)|再尝试（(?:自拟题|改编题)）)<\/strong>/g) || []).length, retryCount, slug + ': retries outside solutions');
    if (en.includes('**Graph samples**')) {
      assert.match(visible, /<strong>Graph samples<\/strong>[^<]*<\/p>\s*<table\b[^]*?<thead>[^]*?<tbody>/, slug + ': graph data without images or help');
    }
  }
  assert.equal((zh.match(/<details/g) || []).length, (en.match(/<details/g) || []).length, slug + ': disclosures');
  assert.deepEqual([...zh.matchAll(/<img[^>]+src="([^"]+)"/g)].map(m => m[1]), [...en.matchAll(/<img[^>]+src="([^"]+)"/g)].map(m => m[1]), slug + ': figures');
  for (const m of en.matchAll(/^#{2,4} (?:Example \d+:|Checkpoint:).*\n\n([\s\S]*?)(?=^#{2,4} |(?![\s\S]))/gm)) {
    const prompt = promptText(m[1]).split('\n\n')[0];
    assert(prompt.length > 0, slug + ': nonempty English example prompt');
    assert(zh.includes(prompt), slug + ': English example prompt');
  }
  for (const m of en.matchAll(/^### Question [^\n]+\n([\s\S]*?)(?=<details)/gm)) assert(zh.includes(promptText(m[1])), slug + ': English practice prompt');
  for (const m of zh.matchAll(/\]\((\/[^)]+)\)|<img[^>]+src="(\/[^" ]+)"/g)) {
    const [target, fragment] = (m[1] || m[2]).split('#');
    const file = path.join('_site', target, target.endsWith('/') ? 'index.html' : '');
    assert(fs.existsSync(file), slug + ': missing ' + target);
    if (fragment) assert(read(file).includes(`id="${decodeURIComponent(fragment)}"`), slug + ': missing anchor ' + fragment);
  }
  assert(zhHtml.includes('href="/zh/alevel/a2-physics/" data-ui="physics">A2 物理</a>') || slug === 'index', slug + ': Chinese breadcrumb');
  for (const formula of zh.match(math) || []) assert(!formula.includes('|'), slug + ': TeX pipe in Markdown');
  const recordIds = slug === 'thermal-physics' ? ['data-specific-heat', 'data-boyle', 'data-charles'] : slug === 'capacitor-charge-and-discharge' ? ['data-rc-records'] : slug === 'radioactive-decay' ? ['model-constant-probability', 'checkpoint-decay-graphs', 'data-decay-records', 'challenge-decay-records', 'retry-counting'] : slug === 'simple-harmonic-motion' ? ['retry-resonance', 'data-pendulum-records'] : slug === 'magnetic-fields-and-moving-charges' ? ['data-magnetic-balance'] : slug === 'electromagnetic-induction' ? ['data-flux-graph'] : slug === 'alternating-current' ? ['data-scope-records'] : slug === 'transformers-and-power-transmission' ? ['data-transformer-efficiency'] : slug === 'nuclear-radius' ? ['data-radius-records'] : slug === 'mass-and-binding-energy' ? ['data-binding-records'] : [];
  for (const id of recordIds) {
    const prompt = promptText(en.split(`{#${id}}`)[1].split('<details')[0]);
    assert(zh.replace(/<img\b[^>]*>\s*/g, '').includes(prompt), id + ': preserve English task and raw data');
  }
  if (slug === 'thermal-physics') {
    for (const html of [enHtml, zhHtml]) {
      assert.match(html, /<h2[^>]*id="latent-heat-measurement"/);
      assert.match(html, /<h3[^>]*id="example-latent-heat"/);
      const energyLines = html.split('\n').filter(line => line.includes('overline{E}'));
      assert.equal(energyLines.length, 3);
      assert(energyLines.every(line => !/<\/?em>/.test(line)), 'energy formulas must not be split by Markdown emphasis');
    }
  }
  if (slug === 'quick-reference') {
    for (const html of [enHtml, zhHtml]) {
      assert.equal((html.match(/<h1\b/g) || []).length, 1, 'Single layout title');
      assert(html.includes('<h2 id="-unit-3-fields-and-their-consequences"'), 'Unit 3 heading');
      assert(html.includes('<h3 id="5--magnetic-fields-310"'), 'Magnetic fields topic');
      assert(html.includes('<h5 id="example-induced-emf"'), 'Worked example under induction');
      for (const id of ['similarities', 'differences', 'how-electric-and-magnetic-fields-are-connected', 'charged-particles-in-electric-and-magnetic-fields', 'velocity-selector-electric--magnetic-fields-combined']) {
        assert(html.includes(`<h4 id="${id}"`), id + ': child heading level');
        assert(html.includes(`href="#${id}"`), id + ': reachable comparison subsection');
      }
    }
    assert(!zh.includes('仅在重力作用下的绳系质点'));
    assert.equal((en.match(/original source not yet traced/g) || []).length, 7);
    assert.equal((zh.match(/原始来源待考/g) || []).length, 7);
  }
}
console.log(`PASS: ${slugs.length} physics page pairs; formulas, English prompts, anchors, disclosures, figures, local links and language navigation`);
