// Run after Jekyll with an optional build directory, or pass converted Markdown
// fragments to checkNotes to test these lessons without building the site.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const text = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
function section(html, id) {
  const parts = html.split('id="' + id + '"');
  assert.equal(parts.length, 2, 'Missing or duplicate anchor ' + id);
  return parts[1].split(/<h[1-6]\b/)[0];
}

function checkOutline(html, route) {
  let previous = 1;
  const ids = new Set();
  for (const [, level, id] of html.matchAll(/<h([1-6])\b[^>]*\bid="([^"]+)"/g)) {
    assert(+level >= 2 && +level <= previous + 1, route + ': heading level at ' + id);
    assert(!ids.has(id), route + ': duplicate ' + id);
    ids.add(id);
    previous = +level;
  }
  for (const [, hash] of html.matchAll(/href="#([^"]+)"/g)) {
    assert(ids.has(decodeURIComponent(hash)), route + ': broken heading link ' + hash);
  }
}

function checkQuickChecks(html, counts) {
  const units = [...html.matchAll(/<h3 id="-unit-(\d+)-quick-check">/g)];
  assert.equal(units.length, counts.length, 'Quick Check units');
  return counts.map((count, i) => {
    const unit = i + 1;
    const group = section(html, '-unit-' + unit + '-quick-check');
    const [questions, ...answers] = group.split('<details>');
    assert.equal(answers.length, count, 'One closed panel per answer in unit ' + unit);
    assert.equal((questions.match(/<li>/g) || []).length, count, 'Complete question list in unit ' + unit);
    assert.doesNotMatch(questions, /<strong>|\*\*|<details/);
    return answers.map((panel, index) => {
      const [body, rest] = panel.split('</details>');
      assert(rest !== undefined && !text(rest), 'No answers outside panels');
      assert.equal(body.match(/<summary>([^<]+)<\/summary>/)?.[1], 'Unit ' + unit + ' · Answer ' + (index + 1));
      const feedback = text(body.split('</summary>')[1]);
      assert(feedback, 'Empty answer in unit ' + unit);
      return feedback;
    });
  });
}

function checkNotes(read) {
  const chemistry = read('igcse/chemistry');
  const biology = read('igcse/biology');
  const transport = read('alevel/as-biology');
  checkOutline(chemistry, 'IG Chemistry');
  checkOutline(biology, 'IG Biology');
  checkOutline(transport, 'AS Biology');
  assert.equal((transport.match(/<h3\b[^>]*id="[^"]*-chapter-/g) || []).length, 7);

  const chemAnswers = checkQuickChecks(chemistry, Array(10).fill(3));
  const bioAnswers = checkQuickChecks(biology, [4, 4, 3, 4, 3, 2]);
  for (const notes of [text(section(chemistry, '-43-identification-of-ions')), chemAnswers[3][2]]) {
    assert.match(notes, /dilute nitric acid.*silver nitrate.*white/i);
    assert.match(notes, /dilute hydrochloric acid.*barium chloride.*white/i);
    assert.match(notes, /carbonate/i);
    assert.match(notes, /introduce chloride/i);
  }
  assert.match(bioAnswers[0][1], /partially permeable membrane.*higher to lower water potential/i);
  assert.match(text(transport), /potometer measures the rate of water uptake.*water stores/i);
  assert.match(text(transport), /2C → 4C → 2C/);
  assert.doesNotMatch(transport, /half the amount of DNA compared to the cell in interphase/i);

  const reference = read('alevel/as-chemistry');
  for (const id of ['electrophilic-addition', 'bromine']) {
    assert(reference.includes('href="/alevel/as-chemistry/alkenes/#' + id + '"'));
    section(read('alevel/as-chemistry/alkenes'), id);
  }
  assert(reference.includes('chemistry-as-alkenes-bromine.svg'));
  assert.doesNotMatch(reference, /general mechanism for all electrophilic addition|C14-img (?:\(|%28)8/);

  for (const prefix of ['', 'zh/']) {
    const prerequisites = read(prefix + 'alevel/a2-biology/prerequisites');
    assert(section(prerequisites, 'transport').includes('volume uptake rate'));
    const volume = Math.PI * 0.50 ** 2 * 12;
    const feedback = text(section(prerequisites, 'retry-feedback'));
    assert(feedback.includes(volume.toFixed(2) + ' mm³'));
    assert(feedback.includes((volume / 4).toFixed(2) + ' mm³ min⁻¹'));

    const ions = read(prefix + 'alevel/a2-chemistry/ions-in-solution');
    for (const [id, number, leak] of [['q3', '08.3', /amphoter|两性/i],
      ['q5', '08.6', /precipitate|bubbles|effervescence|沉淀|气泡/i]]) {
      // A neutral title still leaks the answer if the previous example supplies it.
      const before = ions.split('id="' + id + '"')[0].split(/<h[23]\b/).at(-2);
      const visible = text(before.replace(/<details>[\s\S]*?<\/details>/g, ''));
      assert.doesNotMatch(visible, id === 'q3' ? /amphoter|两性/i :
        /Al³⁺ gives a white precipitate|Al³⁺ 时沉淀为白色/i);
      const question = section(ions, id).split('<details')[0];
      assert(question.includes('June 2024 · ' + number));
      assert.doesNotMatch(text(question), leak);
      const rows = section(ions, 'practice').split('<tr>').filter(row => row.includes('href="#' + id + '"'));
      assert.equal(rows.length, 1);
      assert.doesNotMatch(text(rows[0]), leak);
    }

    const atoms = read(prefix + 'alevel/as-chemistry/atomic-structure');
    assert.doesNotMatch(atoms, /&lt;\/(?:details|div)&gt;|<details\b[^>]*\bopen/);
    const panels = atoms.match(/<details>[\s\S]*?<\/details>/g) || [];
    assert.equal(panels.length, 16, 'Eight separate hint/solution pairs');
    for (const panel of panels) assert.doesNotMatch(panel.slice('<details>'.length), /<details\b|<h[1-6]\b/);
    const spectrum = section(atoms, 'spectrum-check').split('<details')[0];
    assert.match(spectrum, /strongest peak/);
    assert.doesNotMatch(text(spectrum), /24\.0|79\/10\/11/);
    assert.match(spectrum, /alt="[^"]*79, 10, 11/);
    const energy = section(atoms, 'energy-check').split('<details>');
    assert.doesNotMatch(energy[0], /Mg (?:to|→) Al|P (?:to|→) S/);
    assert.match(energy[1], /Mg → Al.*P → S/);
    const retry = section(atoms, 'retry-energy').split('<details>')[2];
    assert.match(retry, /href="#ionisation-evidence"/);
    for (const config of ['3s¹', '3s²', '4s²', '3p³', '3p⁴']) {
      assert(text(retry).includes(config), 'Missing comparison evidence: ' + config);
    }
    assert(section(atoms, 'retry-atoms').includes('63.5'));

    const later = section(read(prefix + 'alevel/as-chemistry/as-review'), 'later-a');
    assert.match(later.split('<details>')[0], /69\.0 and 71\.0.*69\.8.*percentage abundances/);
    assert.match(text(later.split('<details>')[2]), /60%.*40%.*3∶2/);
    assert.equal((69 * 3 + 71 * 2) / 5, 69.8);
  }
}

module.exports = checkNotes;
if (require.main === module) {
  const build = path.resolve(process.argv[2] || path.join(__dirname, '..', '_site'));
  checkNotes(route => {
    const html = fs.readFileSync(path.join(build, route, 'index.html'), 'utf8');
    assert.equal((html.match(/<h1\b/g) || []).length, 1, route + ': expected a single course title');
    return html.match(/<main id="content-container"[^>]*>([\s\S]*?)<\/main>/)[1];
  });
  console.log('Chemistry and biology audit passed: 50 closed answers, outlines, bilingual tasks and feedback.');
}
