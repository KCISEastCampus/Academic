const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const built = url => read(path.join('_site', url, 'index.html'));
const html = fs.readFileSync(path.join(root, '_site/timetable/index.html'), 'utf8');
const data = JSON.parse(html.match(/<script id="exam-timetable-data"[^>]*>([\s\S]*?)<\/script>/)[1]);
assert.equal(data.exams.length, 41);
assert.equal(new Set(data.exams.map(e => e.id)).size, 41);
assert.equal(new Set(data.exams.map(e => e.code)).size, 41);
const subjects = new Set(data.subjects.map(s => s.name));
const minutes = time => {
  assert.match(time, /^(?:[01]\d|2[0-3]):[0-5]\d$/);
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};
const conflicts = [];
for (const exam of data.exams) {
  assert(subjects.has(exam.subject), exam.code);
  assert(['AS', 'A2'].includes(exam.cohort), exam.code);
  assert.equal(exam.grade, exam.cohort === 'AS' ? 'Grade 11' : 'Grade 12');
  assert.match(exam.date, /^2027-01-\d{2}$/);
  const date = new Date(exam.date + 'T12:00:00Z');
  assert.equal(new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(date), exam.day);
  assert.equal(new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date), exam.date_formatted);
  assert.match(exam.duration, /^\d+h(?: \d+m)?$/);
  const [hours, mins = 0] = exam.duration.split(' ').map(part => parseInt(part, 10));
  let previousStart = '';
  for (const sitting of exam.school_sessions) {
    const {start, end} = sitting;
    assert(previousStart < start && start < end, exam.code);
    previousStart = start;
    const span = minutes(end) - minutes(start);
    assert.equal(Boolean(sitting.verify), span !== hours * 60 + mins, exam.code);
    if (sitting.verify) conflicts.push([exam.code, start, end]);
  }
}
assert.equal(data.series_info.waiting_time, '13:40–14:10');
assert.equal(data.exams.flatMap(e => e.school_sessions).length, 52);
assert.equal(data.exams.filter(e => e.school_sessions.length > 1).length, 13);
assert.deepEqual(data.exams.filter(e => !e.school_sessions.length).map(e => e.code).sort(),
  ['AC02', 'AC03', 'AC04', 'BL04', 'BU01', 'BU02', 'EC04', 'PS04']);
assert.deepEqual(conflicts, [['EC01', '19:10', '20:40']]);
for (const code of ['PH02', 'CH04']) assert.equal(data.exams.find(e => e.code === code).date, '2027-01-13');
assert.equal(data.exams.filter(e => e.cohort === 'AS').length, 18);
assert.equal(data.exams.filter(e => e.cohort === 'A2').length, 23);
// Official January 2027 PDF: Chemistry Paper 2 is on Thursday 14 January.
assert.equal(data.exams.find(e => e.code === 'CH02').date, '2027-01-14');
assert(fs.existsSync(path.join(root, '_site', data.series_info.pdf_link)));
const zhHtml = built('/zh/timetable/');
assert.match(read('timetable/index.md'), /^lang: en$/m);
assert.match(read('zh/timetable/index.md'), /^translation_of: \/timetable\/$/m);
for (const [page, lang, target] of [[html, 'en', '/zh/timetable/'], [zhHtml, 'zh-CN', '/timetable/']]) {
  assert(page.includes(`<html lang="${lang}">`));
  assert(page.match(/<a[^>]*id="languageSwitch"[^>]*>/)[0].includes(`href="${target}"`));
  assert(page.includes('hreflang="en" href="https://academic.kcisec.site/timetable/"'));
  assert(page.includes('hreflang="zh-CN" href="https://academic.kcisec.site/zh/timetable/"'));
  const nav = page.match(/<div class="site-nav-links"[^>]*>([\s\S]*?)<\/div>/)[1];
  const active = [...nav.matchAll(/<a[^>]*class="[^"]*\bactive\b[^"]*"[^>]*>/g)];
  assert.equal(active.length, 1);
  assert(active[0][0].includes(`href="${lang === 'en' ? '/timetable/' : '/zh/timetable/'}"`));
  const ui = JSON.parse(page.match(/<script id="exam-timetable-ui"[^>]*>([\s\S]*?)<\/script>/)[1]);
  assert.equal(ui.weekdays.length, 5);
  assert(page.includes(`<span>${ui.calendar}</span>`));
  assert(page.includes(`aria-label="${ui.details}"`));
  assert(page.includes(ui.waiting + ' ' + data.series_info.waiting_time));
  assert(page.includes(ui.school_times) && page.includes(ui.time_conflict));
  const home = built(lang === 'en' ? '/' : '/zh/');
  assert(home.includes('14:30–16:00') && home.includes('16:20–17:50'));
  const revision = built(lang === 'en' ? '/revision/' : '/zh/revision/');
  const ph03 = revision.match(/id="PH03"[^>]*>([\s\S]*?)<\/a>/)[1];
  assert(ph03.includes('14:30–16:30') && ph03.includes('16:20–18:20'));
  assert.match(page, /<span role="status" aria-atomic="true">[^<]+<strong data-filter-count>41<\/strong>[^<]+<\/span>/);
  assert.match(page, /<p role="status" aria-atomic="true" data-calendar-day-status><\/p>/);
  assert.match(page, /<button type="button" [^>]+ aria-controls="timetable-day-agenda" data-agenda-jump>/);
  assert.match(page, /<h2 id="timetable-agenda-date" [^>]+ tabindex="-1">/);
}
assert.deepEqual(JSON.parse(zhHtml.match(/<script id="exam-timetable-data"[^>]*>([\s\S]*?)<\/script>/)[1]), data, 'Both languages must share the same examination data');

// Published OxfordAQA entry codes do not always have the same names in the finder.
const practiceUnits = page => JSON.parse(page.match(/<script [^>]*id="paperpick-units"[^>]*>([\s\S]*?)<\/script>/)[1]);
const routes = practiceUnits(html);
assert.deepEqual(practiceUnits(zhHtml), routes);
assert.equal(Object.keys(routes).length, 37);
const mapping = {
  PH: ['physics', 'U1 U2 U3 U4 U5'], MA: ['mathematics', 'P1 PSM1 P2 S2 M2'],
  FM: ['further-math', 'FP1 FPSM1 FP2 FS2 FM2'], BL: ['biology', 'U1 U2 U3 U4 U5'],
  CH: ['chemistry', 'U1 U2 U3 U4 U5'], EC: ['economics', 'U1 U2 U3 U4'],
  BU: ['business', 'U1 U2 U3 U4'], PS: ['psychology', 'U1 U2 U3 U4']
};
for (const {code} of data.exams) {
  if (code.startsWith('AC')) { assert.equal(routes[code], undefined); continue; }
  const [subject, units] = mapping[code.slice(0, 2)];
  assert.deepEqual(routes[code], [subject, units.split(' ')[Number(code.slice(2)) - 1]]);
}

// Verify language-aware navigation on every translated page, including English fallbacks.
const translatedPages = fs.readdirSync(path.join(root, 'zh'), { recursive: true })
  .filter(file => /\.(md|markdown)$/.test(file))
  .map(file => read(path.join('zh', file)))
  .map(source => ({
    original: source.match(/^translation_of: (.+)$/m)?.[1].trim(),
    url: source.match(/^permalink: (.+)$/m)?.[1].trim()
  }))
  .filter(page => page.original && page.url);
const navUrls = ['/', '/alevel/', '/igcse/', '/timetable/', '/student-council/', '/contributors/', 'https://paperpick.app/?utm_source=academic&amp;utm_medium=referral&amp;utm_content=nav'];
for (const page of translatedPages) {
  const nav = built(page.url).match(/<div class="site-nav-links"[^>]*>([\s\S]*?)<\/div>/)[1];
  const links = [...nav.matchAll(/<a href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(links, navUrls.map(url => translatedPages.find(page => page.original === url)?.url || url), page.url);
  for (const url of links.filter(url => url.startsWith('/'))) assert(fs.existsSync(path.join(root, '_site', url, 'index.html')), `Broken navigation: ${page.url} -> ${url}`);
}
console.log('Timetable data passed: 41 papers, 52 school sittings across 33 papers, EC01 warning and board dates.');
console.log(`Bilingual timetable and navigation passed on ${translatedPages.length} Chinese pages: paired switches, hreflang, active links, shared data and existing destinations.`);

// Exercise the timetable's responsive defaults, live text updates and explicit agenda jump.
const vm = require('node:vm');
const script = read('assets/js/exam_timetable.js');
for (const [page, lang, width] of [[html, 'en', 1360], [zhHtml, 'zh-CN', 375]]) {
  let activeElement;
  function control(attrs = {}) {
    return {
      attrs,
      textContent: '',
      classList: { add() {}, remove() {}, toggle() {} },
      getAttribute(key) { return this.attrs[key]; },
      setAttribute(key, value) { this.attrs[key] = value; },
      addEventListener(type, handler) { this[type] = handler; },
      focus() { activeElement = this; }
    };
  }
  const viewButtons = ['calendar', 'list'].map(mode => control({ 'data-view-mode': mode }));
  const calendar = { ...control(), style: {} };
  const search = control();
  const count = { textContent: '41' };
  let dateButtons;
  const matrix = {
    set innerHTML(markup) {
      this.markup = markup;
      dateButtons = Array.from(markup.matchAll(/data-mobile-date="([^"]+)" aria-pressed="([^"]+)"/g),
        ([, date, pressed]) => control({ 'data-mobile-date': date, 'aria-pressed': pressed }));
    },
    get innerHTML() { return this.markup; },
    querySelectorAll: () => dateButtons,
    querySelector: () => dateButtons.find(button => button.attrs['aria-pressed'] === 'true')
  };
  const mobile = {};
  const dayStatus = { textContent: '' };
  const jump = control();
  const heading = control();
  let scrolls = 0;
  heading.scrollIntoView = () => { scrolls++; };
  const cards = {};
  const grid = {};
  const ledger = { style: {}, querySelectorAll: () => [] };
  const modal = control();
  const modalTimes = {};
  const conflict = {};
  const rootNode = {
    querySelector: selector => ({
      '[data-timetable-calendar]': calendar,
      '[data-calendar-grid]': grid,
      '[data-timetable-days]': ledger,
      '[data-calendar-mobile]': mobile,
      '[data-timetable-search]': search,
      '[data-filter-count]': count,
      '[data-calendar-matrix]': matrix,
      '[data-calendar-day-status]': dayStatus,
      '[data-agenda-jump]': jump,
      '[data-agenda-count]': {},
      '[data-agenda-cards]': cards
    })[selector],
    querySelectorAll: selector => selector === '[data-view-mode]' ? viewButtons : []
  };
  const ui = JSON.parse(page.match(/<script id="exam-timetable-ui"[^>]*>([\s\S]*?)<\/script>/)[1]);
  vm.runInNewContext(script, {
    window: { innerWidth: width }, console, Intl, Date,
    document: {
      documentElement: { lang },
      body: { style: {} },
      querySelector: () => rootNode,
      getElementById: id => ({
        'exam-timetable-data': { textContent: JSON.stringify(data) },
        'exam-timetable-ui': { textContent: JSON.stringify(ui) },
        'timetable-agenda-date': heading,
        examDetailModal: modal,
        modalExamTimes: modalTimes,
        modalTimeConflict: conflict
      })[id],
      addEventListener() {}
    }
  });
  assert.equal(calendar.style.display, width === 375 ? 'none' : 'block');
  assert.equal(viewButtons[1].attrs['aria-pressed'], String(width === 375));
  assert.match(matrix.innerHTML, /data-mobile-date="2027-01-05" aria-pressed="true" aria-label="[^"]*2027[^"]*4 (?:份试卷|papers)"/);
  for (const view of [grid, ledger]) {
    assert(view.innerHTML.includes(ui.unlisted));
    assert(view.innerHTML.includes('19:10–20:40') && view.innerHTML.includes(ui.verify_time));
  }
  assert(cards.innerHTML.includes('18:10–19:40'));
  const openPaper = code => calendar.click({ target: { closest: () => control({ 'data-exam-id': code }) } });
  openPaper('EC01');
  assert.equal(conflict.hidden, false);
  assert(modalTimes.innerHTML.includes(ui.verify_time));
  openPaper('BU01');
  assert.equal(conflict.hidden, true);
  assert(modalTimes.innerHTML.includes(ui.unlisted));
  openPaper('FM02');
  assert.match(modalTimes.innerHTML, /14:30–16:00.*16:20–17:50.*16:50–18:20/);
  viewButtons[0].click();
  assert.equal(calendar.style.display, 'block');
  assert.equal(viewButtons[0].attrs['aria-pressed'], 'true');

  search.focus();
  search.value = 'PH03';
  search.input();
  assert.equal(count.textContent, '1');
  assert(dayStatus.textContent.endsWith(`1 ${ui.paper}`));
  assert.equal(activeElement, search);
  search.value = 'no-matching-paper';
  search.input();
  assert.equal(count.textContent, '0');
  assert.equal(mobile.hidden, true);
  search.value = '';
  search.input();
  assert.equal(count.textContent, '41');
  assert.equal(mobile.hidden, false);
  assert.equal(activeElement, search);

  const previousDay = matrix.querySelector();
  const emptyDay = dateButtons.find(button => button.attrs['data-mobile-date'] === '2027-01-20');
  emptyDay.focus();
  emptyDay.click();
  assert.equal(emptyDay.attrs['aria-pressed'], 'true');
  assert.equal(previousDay.attrs['aria-pressed'], 'false');
  assert(dayStatus.textContent.endsWith(`0 ${ui.papers}`));
  assert(cards.innerHTML.includes(ui.no_exams));
  const expectedDate = lang === 'en' ? '20 Jan' : '1月20日';
  assert.equal(jump.textContent, ui.view_date_papers.replace('{date}', expectedDate));
  assert.equal(activeElement, emptyDay);
  assert.equal(scrolls, 0);
  jump.click();
  assert.equal(activeElement, heading);
  assert.equal(scrolls, 1);

  search.focus();
  search.value = 'PH03';
  search.input();
  assert.equal(matrix.querySelector().attrs['data-mobile-date'], '2027-01-20');
  assert.equal(activeElement, search);
  assert.equal(scrolls, 1);
}
console.log('Timetable interaction passed in English and Chinese: view defaults, filter counts, date status, focus and agenda jump.');
