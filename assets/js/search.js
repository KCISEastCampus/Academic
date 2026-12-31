(function() {
  'use strict';

  const searchInput = document.getElementById('search-input');
  const searchResults = document.getElementById('search-results');

  if (!searchInput || !searchResults) {
    return;
  }
  const dialog = document.getElementById('siteSearchDialog');
  const status = document.getElementById('search-status');
  const pageLanguage = document.documentElement.lang === 'zh-CN' ? 'zh-CN' : 'en';
  function message(key) {
    return window.siteLanguage?.text?.(key) || status?.getAttribute('data-' + key) || '';
  }

  let statusKey;
  function announce(key, count) {
    statusKey = key;
    if (status) status.textContent = message(key).replace('%count%', count);
  }

  const units = JSON.parse(document.getElementById('study-units')?.textContent || '{}');
  const resultLimit = 10;
  const unitCode = /(?<![a-z0-9])[a-z]{2}\d{2}(?![a-z0-9])/i;
  const unitPrefixes = new Set(Object.keys(units).map(code => code.slice(0, 2)));

  function splitQuery(query) {
    query = query.normalize('NFKC');
    // Accept "PH-04 热学" and "热学 PH 04" without turning "is 37%" into a code.
    query = query.replace(/(?<![a-z0-9])([a-z]{2})(?:\s+|\s*[-‐]\s*)(\d{2})(?![a-z0-9])/gi,
      (match, prefix, number) => match === query || unitPrefixes.has(prefix.toUpperCase()) ? prefix + number : match);
    const code = query.match(unitCode)?.[0];
    const unit = code?.toUpperCase();
    if (!units[unit]) return { text: query };
    return { unit, text: query.replace(code, ' ').replace(/\s+/g, ' ').trim() };
  }

  // Both indexes are local. Neither the query nor a URL from the text index
  // can become a PaperPick destination.
  const practiceSource = searchInput.getAttribute('data-practice-source');
  const practiceBase = searchInput.getAttribute('data-paperpick-url');
  let practiceReady;

  function loadPracticeIndex() {
    if (!practiceSource || !practiceBase) return null;
    // A stalled optional download must not hold all subsequent searches open.
    return practiceReady ||= fetch(practiceSource, { signal: globalThis.AbortSignal?.timeout?.(2500) })
      .then(response => {
        if (!response.ok) throw new Error('Practice index unavailable');
        return response.json();
      })
      .catch(() => { practiceReady = null; return null; });
  }

  function practiceMatch(index, { unit, text }) {
    if (!index?.units || !index?.subjects || !Array.isArray(index.topics)) return;
    const language = pageLanguage === 'zh-CN' ? 'zh' : 'en';
    const normalize = s => s.normalize('NFKC').trim().toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
    const term = normalize(text);
    let code = unit || term.toUpperCase(), topic;
    if (term && (unit || !Object.hasOwn(index.units, code))) {
      const bilingual = bilingualTerms(term);
      const found = index.topics.filter(t => (!unit || t.code === unit) &&
        ([t.zh, t.en, ...t.aliases].some(name => normalize(name) === term) ||
          bilingual?.every(part => part === normalize(t.zh) || part === normalize(t.en))));
      // Ambiguous or partial text stays an ordinary Academic search.
      if (found.length !== 1) return;
      topic = found[0];
      code = topic.code;
    }
    if (!Object.hasOwn(index.units, code)) return;
    const [course, bankUnit] = index.units[code];
    const subject = index.subjects[course]?.[language];
    if (!subject || !/^[a-z-]+$/.test(course) || !/^[A-Z]+\d+$/.test(bankUnit)) return;
    const landing = units[code];
    const lesson = resultUrl(topic ? topic.lessons[language] : landing?.url);
    const title = code + ' · ' + (topic?.[language] || landing?.title || subject);
    const target = new URL(course + '/', practiceBase);
    const params = target.searchParams;
    params.set('unit', bankUnit);
    params.set('view', 'questions');
    params.set('units', bankUnit);
    if (topic) params.set('chapters', topic.chapters);
    params.set('lesson_lang', language);
    if (topic) params.set('lesson_topic', topic.id);
    params.set('utm_source', 'academic');
    params.set('utm_medium', 'referral');
    params.set('utm_content', 'search');
    return {
      title, lesson, url: target.href, topic: !!topic,
      key: lesson && new URL(lesson).pathname.replace(/^\/zh\//, '/'),
      lang: topic ? pageLanguage : landing?.lang || pageLanguage
    };
  }

  function practiceRow(match) {
    const row = document.createElement('div');
    row.className = 'search-practice';
    const heading = document.createElement(match.lesson ? 'a' : 'div');
    heading.className = 'search-practice-heading';
    heading.lang = match.lang;
    const title = document.createElement('strong');
    title.textContent = match.title;
    heading.appendChild(title);
    if (match.lesson) {
      heading.classList.add('list-group-item');
      heading.href = match.lesson;
      heading.setAttribute('data-language-explicit', '');
      const note = document.createElement('span');
      const key = match.topic ? 'search_lesson' : 'search_unit_notes';
      note.textContent = message(key);
      note.setAttribute('data-ui', key);
      heading.appendChild(note);
    }
    const practice = document.createElement('a');
    practice.className = 'list-group-item search-practice-link';
    practice.href = match.url;
    practice.target = '_blank';
    practice.rel = 'noopener noreferrer';
    practice.setAttribute('data-language-explicit', '');
    practice.setAttribute('aria-label', match.title + ' · PaperPick ' + message('search_practice') + ' (' + message('search_external') + ')');
    const label = document.createElement('span');
    label.textContent = message('search_practice');
    label.setAttribute('data-ui', 'search_practice');
    const arrow = document.createElement('span');
    arrow.textContent = '↗';
    arrow.setAttribute('aria-hidden', 'true');
    practice.append('PaperPick ', label, arrow);
    row.append(heading, practice);
    return row;
  }

  let pagefindReady;

  function loadPagefind() {
    return import(/* webpackIgnore: true */ '/pagefind/pagefind.js')
      .then(mod => {
        const pf = mod?.default || mod;
        if (!pf?.createInstance) return pf;

        // Pagefind selects the document language. Both language indexes live
        // in the same build, with the second loaded only when search is used.
        const engine = pf.createInstance();
        const language = pageLanguage === 'en' ? 'zh-cn' : 'en';
        const index = new URL('/pagefind/', location.origin);
        return engine.init().then(() => engine.mergeIndex(index.href, { language })).then(() => engine);
      })
      .catch(error => {
        console.error('Pagefind failed to load:', error);
        return null;
      });
  }

  // Definitions in lessons are written as 中文（English）. Both halves must
  // belong to the same indexed pair, not just the same section or page.
  function bilingualTerms(query) {
    const parts = query.replace(/\(([^()]+)\)$/, ' $1')
      .split(/(?<=\p{Script=Han})\s*(?=[a-z])|(?<=[a-z])\s*(?=\p{Script=Han})/iu);
    return parts.length === 2 ? parts.map(part => part.trim().toLowerCase()) : null;
  }

  function exactTopic(topics, query) {
    if (!topics) return;
    const bilingual = bilingualTerms(query);
    for (const [id, topic] of Object.entries(topics)) {
      const terms = topic.terms.find(pair => pair.some(term => term.toLowerCase() === query) ||
        bilingual?.every(part => pair.some(term => term.toLowerCase() === part)));
      if (terms) return { id, title: topic.title, terms, summary: topic.summary };
    }
  }

  // Match the student's wording, even if Pagefind only indexed the textbook term.
  // Use whole tokens for short Latin symbols, e.g. "PI" must not match "pilot".
  function normalized(value) {
    return value.normalize('NFKC').toLowerCase()
      .replace(/(?:μ|\bmu)\s*r\b/g, 'μr')
      .replace(/\s*([=≤%/^])\s*/g, '$1')
      .replace(/\s+/g, ' ').trim();
  }

  function matchedQuestions({ text, unit }) {
    if (!text) return [];
    const q = normalized(text);
    // A remaining code is an unknown or second unit. Leave it to full-text search.
    if (unitCode.test(q)) return [];
    const words = new Set(q.match(/[a-z0-9]+/g));
    const quantities = new Set(q.match(/\d+(?:\.\d+)?%?/g));
    const matches = term => {
      const key = normalized(term);
      if (/^\d+(?:\.\d+)?%?$/.test(key)) return quantities.has(key);
      return /^[a-z0-9]+$/.test(key) ? words.has(key) : q.includes(key);
    };
    return (window.siteLanguage?.questions || []).filter(route => {
      if (unit && route.code !== unit) return false;
      const exact = ['en', 'zh-CN'].some(lang => normalized(route[lang]?.question || '').replace(/[?。]$/, '') === q.replace(/[?。]$/, ''));
      return exact || route.rules.some(groups => groups.every(group => group.some(matches)));
    });
  }

  function questionMatches(filter) {
    const results = [];
    for (const route of matchedQuestions(filter)) {
      const copy = route[pageLanguage];
      const path = route.lessons[pageLanguage === 'zh-CN' ? 'zh' : 'en'];
      const url = resultUrl(path);
      if (!url) continue;
      const target = new URL(url);
      target.hash = route.learn;
      results.push({
        key: target.pathname.replace(/^\/zh\//, '/'), url: target.href, lang: pageLanguage,
        question: true, title: copy.question, section: route.code + ' · ' + copy.section,
        course: true, relevance: 6, preferred: true
      });
    }
    return results;
  }

  // The directory also accepts partial terms, without downloading either full-text index.
  const library = document.getElementById('question-filter');
  if (library && window.siteLanguage?.questions?.length) {
    const field = library.querySelector('input');
    const subject = library.querySelector('select');
    const reset = library.querySelector('button');
    const count = library.querySelector('[role=status]');
    const subjects = new Map();
    const rows = window.siteLanguage.questions.map(q => {
      const key = q.en.subject === 'Mechanics' ? 'Mathematics' : q.en.subject;
      if (q.en.subject === key) subjects.set(key, q[pageLanguage].subject);
      const terms = [q.code, q.stage, ...Object.values(q.en), ...Object.values(q['zh-CN']), ...q.rules.flat(2)];
      return { q, key, item: document.getElementById(q.id), text: normalized(terms.join(' ')) };
    });
    // A stale script should never make the static directory inaccessible.
    if (rows.every(row => row.item?.classList.contains('question-row'))) {
      const groups = [...document.querySelectorAll('.question-group')];
      for (const [key, name] of [...subjects].sort()) subject.add(new Option(name, key));
      function filterDirectory() {
        const query = normalized(field.value);
        const filter = splitQuery(query);
        const terms = filter.text.split(/\s+/);
        const questions = matchedQuestions(filter);
        let visible = 0;
        for (const {q, key, item, text} of rows) {
          const matches = questions.includes(q) || terms.every(term => text.includes(term));
          item.hidden = Boolean((subject.value && key !== subject.value) || (filter.unit && filter.unit !== q.code) || !matches);
          if (!item.hidden) visible++;
        }
        for (const group of groups) {
          group.hidden = !group.querySelector('.question-row:not([hidden])');
          const link = document.querySelector('.question-quick a[href="#' + group.getAttribute('aria-labelledby') + '"]');
          if (link) link.hidden = group.hidden;
        }
        count.textContent = visible ? count.dataset.format.replace('%count%', visible).replace('%total%', rows.length) : count.dataset.empty;
        reset.disabled = !query && !subject.value;
      }
      function clearFilters() {
        field.value = subject.value = '';
        filterDirectory();
      }
      field.addEventListener('input', filterDirectory);
      subject.addEventListener('change', filterDirectory);
      reset.addEventListener('click', () => { clearFilters(); field.focus(); });
      window.addEventListener('hashchange', () => {
        const target = document.getElementById(location.hash.slice(1));
        if (!target?.closest('[hidden]')) return;
        clearFilters();
        target.scrollIntoView({block: 'start'});
      });
      library.hidden = false;
      filterDirectory();
    }
  }

  // Pagefind may split a phrase across <mark>s, or return a formula that
  // cleanExcerpt omits. Score only text that can actually be shown to a reader.
  function matchingSection(entry, q, topic, titleMatch, showSources, indexedPhrase) {
    if (!q) return { excerpt: entry.description || entry.excerpt };
    // For a named English concept, incidental words in different contexts
    // (e.g. "constant probability per unit time") are not an explanation.
    const words = indexedPhrase ? [normalized(q)] : normalized(q).split(' ').filter(Boolean);
    const matches = value => {
      const text = normalized(String(value || ''));
      return words.reduce((score, word) => score + Number(text.includes(word)), 0);
    };
    const bestSentence = raw => {
      if (!raw) return '';
      // Avoid showing an unrelated introduction from the JSON fallback index.
      const text = String(raw).replace(/<\/?mark\b[^>]*>/gi, '');
      const lines = text.split(/(?<=[。！？])|(?<=[.!?])\s+|\n+/u);
      let winner = '', high = 0;
      for (const line of lines) {
        const prose = cleanExcerpt(line);
        // Ignore navigation text that Pagefind sometimes includes at section boundaries.
        if (/上一课|下一课|课程目录|previous lesson|next lesson|course index/i.test(prose)) continue;
        const score = matches(prose);
        if (score > high) { winner = prose; high = score; }
        if (score === words.length) break;
      }
      return winner;
    };
    const parts = (entry.parts || []).filter(part => part.anchor?.id &&
      (showSources || !/^sources?(?:-|$)/.test(part.anchor.id)));
    if (topic) {
      const same = parts.find(part => part.anchor.id === topic.id);
      return { heading: topic, excerpt: topic.summary || (topic.terms.length > 1 ? topic.terms.join(' · ') :
        bestSentence(same?.plain_excerpt || same?.excerpt)) };
    }
    // A page-title search should open the resource, not an incidental example
    // that repeats its name halfway down the page.
    if (titleMatch) return { excerpt: cleanExcerpt(entry.description) || cleanExcerpt(entry.excerpt || entry.content) };
    let best, high = 0;
    for (const part of parts) {
      const excerpt = bestSentence(part.plain_excerpt || part.excerpt);
      const title = part.title || '';
      const exact = title.toLowerCase().includes(q);
      const score = matches(title + ' ' + excerpt) * 2 + Number(exact);
      if (score > high) {
        high = score;
        best = { heading: { title, id: part.anchor.id }, excerpt, exact };
      }
    }
    if (best && high >= words.length * 2) return best;
    const raw = entry.excerpt || entry.content;
    const excerpt = bestSentence(raw) || bestSentence(entry.description);
    // A lone token ("constant" in "constant speed") does not establish the
    // requested concept. Never deep-link it as a match for "time constant".
    if ((indexedPhrase || words.length > 1) && (entry.excerpt || parts.length) &&
        matches(excerpt) < words.length) return null;
    return { excerpt };
  }

  // Prefer a definition or unit heading to an incidental mention in an exercise.
  function rankResults(entries, { text, unit }, questions) {
    const q = text.toLowerCase();
    const showSources = /来源|出处|大纲|参考资料|sources?|references?|specification/.test(q);
    // A full resource title is one phrase. For named resources, reject
    // suggestions that only match a fragment (such as "T" for "TMUA").
    const indexedPhrase = /^[a-z]+(?:\s+[a-z]+)+$/.test(q) &&
      entries.some(entry => normalized(entry.title) === normalized(q) || exactTopic(entry.topics, q));
    const namedResource = !unit && q && entries.some(entry => entry.title.toLowerCase().includes(q));
    const candidates = [...questions];
    // A single-language article may have two interface titles but only one
    // indexed language. Resolve either exact title to the current interface.
    if (q && !unit) {
      for (const pair of window.siteLanguage?.originals || []) {
        if (!Object.values(pair).some(item => normalized(item.title) === normalized(q))) continue;
        const item = pair[pageLanguage];
        const url = resultUrl(item.url);
        if (url) candidates.push({
          key: new URL(url).pathname.replace(/^\/zh\//, '/'), lang: pageLanguage, url,
          title: item.title, excerpt: item.description, course: false, relevance: 4.5, preferred: true
        });
      }
    }
    if (unit && !q) {
      const landing = units[unit];
      const url = new URL(landing.url, location.origin);
      candidates.push({
        key: url.pathname.replace(/^\/zh\//, '/'), lang: landing.lang, url: url.href,
        title: unit + ' · ' + landing.title, excerpt: landing.scope,
        course: true, relevance: 5, preferred: true
      });
    }
    for (const entry of entries) {
      if (unit && entry.unit !== unit) continue;
      const href = resultUrl(entry.url);
      if (!href) continue;
      const url = new URL(href);
      const key = url.pathname.replace(/^\/zh\//, '/');
      const lang = entry.lang || 'en';
      const topic = q ? exactTopic(entry.topics, q) : null;
      const titleMatch = !q || entry.title.toLowerCase().includes(q);
      const matched = matchingSection(entry, q, topic, titleMatch, showSources, indexedPhrase);
      if (!matched) continue;
      const { heading, excerpt, exact } = matched;
      if (!titleMatch && !heading && !excerpt) {
        // Pagefind can fall back to a single variable such as "z" for an
        // unknown word. Keep word stems and prefixes, not these empty hits.
        if (namedResource || (/^[a-z]{4,}$/.test(q) && entry.excerpt?.includes('<mark>') &&
            !entry.excerpt.toLowerCase().includes(q.slice(0, 3)))) continue;
      }
      if (heading) url.hash = heading.id;

      const section = [entry.section, entry.unit, heading?.title]
        .filter(label => label && label !== entry.title).join(' · ');
      const fullTitle = q && normalized(entry.title) === normalized(q);
      const relevance = fullTitle ? 4.5 : topic ? (topic.summary ? 3.5 : 4) : titleMatch ? 3 : exact ? 2 : heading ? 1 : 0;
      candidates.push({
        key, lang, title: entry.title, url: url.href, section,
        excerpt,
        course: !!entry.section, relevance, position: Number(entry.position) || Infinity,
        preferred: lang === pageLanguage
      });
    }

    // Stable sort preserves Pagefind's relevance among equally useful matches.
    // A direct title or concept beats a lesson which only mentions the query.
    const priority = item => item.relevance >= 3 ? item.relevance : 0;
    candidates.sort((a, b) => priority(b) - priority(a) || b.course - a.course || b.relevance - a.relevance ||
      b.preferred - a.preferred || (unit && !q ? a.position - b.position : 0));
    const seen = new Set();
    return candidates.filter(item => {
      if (seen.has(item.key)) return false;
      seen.add(item.key);
      return true;
    });
  }

  async function searchPages({ text, unit }) {
    const pf = await (pagefindReady ||= loadPagefind());
    if (pf) {
      try {
        // Filter before selecting the top matches, so other units cannot crowd
        // out a lesson whose title does not repeat the examination code.
        const words = bilingualTerms(text)?.join(' ') || text;
        const search = await pf.search(words || null, unit ? { filters: { unit } } : {});
        // A code alone has no relevance order. Sort the whole unit (both languages)
        // by the lesson sequence before applying the display limit.
        // The merged language indexes have very different score scales. Keep
        // the best hits from each one before fetching and ranking fragments.
        // Unrecognised fragment IDs retain the ordinary bounded shortlist.
        let hits = search.results;
        if (text && hits.length > 2 * resultLimit) {
          const limit = 2 * resultLimit;
          const shortlist = new Set();
          for (const prefix of ['en_', 'zh-cn_']) {
            let count = 0;
            for (const hit of hits) {
              if (!hit.id?.startsWith(prefix)) continue;
              shortlist.add(hit);
              if (++count === resultLimit) break;
            }
          }
          // Reuse any unfilled slots, keeping the same request budget and order.
          for (const hit of hits) {
            if (shortlist.size === limit) break;
            shortlist.add(hit);
          }
          hits = hits.filter(hit => shortlist.has(hit));
        }
        // A code left in the query has no local unit filter. Pagefind can
        // suggest PH03 for PH99 or the expression EC for EC01. Require an
        // actual mention, including on overview pages with no unit metadata.
        const code = text.match(unitCode)?.[0];
        const literalCode = code && new RegExp('(?<![a-z0-9])' + code + '(?![a-z0-9])', 'i');
        const pages = await Promise.all(hits.map(async result => {
          const { meta, sub_results, url, excerpt, content } = await result.data();
          if (literalCode && ![meta.unit, meta.title, content, excerpt].some(value => value && literalCode.test(value))) return null;
          return {
            title: meta.title, url, lang: meta.language, section: meta.section,
            unit: meta.unit, position: meta.position, topics: meta.topics && JSON.parse(meta.topics),
            parts: sub_results, description: meta.description, excerpt
          };
        }));
        return pages.filter(Boolean);
      } catch (error) {
        console.error('Pagefind search failed:', error);
      }
    }

    await loadSearchData();
    const q = text.toLowerCase();
    return searchData.filter(item => (!unit || item.unit === unit) &&
      (!q || item._lowerTitle.includes(q) || item._lowerContent.includes(q) || exactTopic(item.topics, q)));
  }

  function cleanExcerpt(value) {
    const excerpt = String(value || '')
      .replace(/<[^>]*>/g, ' ')
      // Mark whole formulas before splitting sentences, including decimal points in TeX.
      .replace(/\$\$[\s\S]*?\$\$|\$[^$\n]*\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)/g, '\uFFFD')
      .replace(/\s+/g, ' ')
      .trim();

    // Omit formula-bearing sentences, not just their formulas, to preserve meaning.
    const sentences = excerpt.split(/(?<=[。！？])|(?<=[.!?])\s+/u);
    let summary = '';
    for (const sentence of sentences) {
      if (/[\uFFFD$\\{}^_]|[A-Za-z]\w*\s*=/.test(sentence)) continue;
      const next = (summary + ' ' + sentence).trim();
      if (next.length > 120) break;
      summary = next;
    }
    return summary;
  }

  function resultUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    try {
      const url = new URL(value, location.origin);
      if (url.origin === location.origin && (url.protocol === 'https:' || url.protocol === 'http:')) return url.href;
    } catch { /* Ignore an unreadable address in the index. */ }
    return null;
  }

  function renderResults(ranked, practice) {
    if (practice) {
      ranked = [practice, ...ranked.filter(item => item.question || item.key !== practice.key)];
    }
    searchResults.innerHTML = '';
    // Each keyboard destination uses one slot, even when two links share a row.
    const extraLink = practice?.lesson ? 1 : 0;
    const matches = ranked.slice(0, resultLimit - extraLink);
    const countKey = ranked.length + extraLink > resultLimit ? 'search_limit' : 'search_count';
    announce(matches.length ? countKey : 'no_matches', matches.length + extraLink);

    if (!matches.length) {
      searchResults.style.display = 'block';
      const suggestions = document.getElementById('search-empty-links');
      if (suggestions) {
        // The live status already announces zero results. Offer the page's own next steps.
        searchResults.appendChild(suggestions.content.cloneNode(true));
        return;
      }
      const noResult = document.createElement('div');
      noResult.classList.add('list-group-item');
      noResult.setAttribute('data-ui', 'no_matches');
      noResult.textContent = message('no_matches') || (pageLanguage === 'zh-CN' ? '没有找到匹配结果' : 'No results found');
      searchResults.appendChild(noResult);
      window.siteLanguage?.apply?.();
      return;
    }

    searchResults.style.display = 'block';
    matches.forEach(result => {
      if (result === practice) {
        searchResults.appendChild(practiceRow(practice));
        return;
      }
      const item = document.createElement('a');
      item.href = result.url;
      item.lang = result.lang;
      // Keep the title, excerpt and destination from the same indexed page.
      item.setAttribute('data-language-explicit', '');
      item.classList.add('list-group-item', 'list-group-item-action');

      const title = document.createElement('div');
      title.classList.add('fw-bold');
      title.textContent = result.title;
      const chineseResource = /^\/(?:zh\/)?(?:study-methods|admissions\/tmua-esat|alevel\/fx-cg50)(?:\/|$)/.test(new URL(result.url, location.origin).pathname);
      if ((chineseResource && pageLanguage === 'en') || result.lang !== pageLanguage) {
        const language = document.createElement('span');
        language.classList.add('search-result-language');
        language.textContent = chineseResource ? (pageLanguage === 'en' ? 'Chinese original' : '中文原文') :
          result.lang === 'zh-CN' ? '中文' : 'English';
        title.appendChild(language);
      }
      item.appendChild(title);

      if (result.section && result.section !== result.title) {
        const section = document.createElement('small');
        section.classList.add('search-result-section');
        section.textContent = result.section;
        item.appendChild(section);
      }

      const excerpt = cleanExcerpt(result.excerpt);
      const label = excerpt.replace(/[.!?。！？]+$/u, '');
      if (label && excerpt !== result.title && !result.section?.endsWith(label) && !result.section?.endsWith(excerpt)) {
        const snippet = document.createElement('small');
        snippet.classList.add('search-result-excerpt');
        snippet.textContent = excerpt;
        item.appendChild(snippet);
      }

      searchResults.appendChild(item);
    });
    window.siteLanguage?.apply?.();
  }

  let searchData = null;
  const searchUrl = searchInput.getAttribute('data-search-source') || '/search.json';

  let searchDataReady;
  function loadSearchData() {
    // Share the fallback download across searches, only when Pagefind is unavailable.
    return searchDataReady ||= fetch(searchUrl)
      .then(r => {
        if (!r.ok) throw new Error('Search index unavailable');
        return r.json();
      })
      .then(data => {
        searchData = data.map(item => ({
          ...item,
          _lowerTitle: item.title ? item.title.toLowerCase() : '',
          _lowerContent: item.content ? item.content.toLowerCase() : ''
        }));
      })
      .catch(error => { searchDataReady = null; throw error; });
  }

  let debounceTimer = null;
  let currentSearchId = 0;
  let renderedQuery = '';

  function runSearch(query, restore) {
    const searchId = ++currentSearchId;

    clearTimeout(debounceTimer);
    renderedQuery = '';
    statusKey = '';
    searchResults.style.display = 'none';
    if (status) status.textContent = '';

    if (query.length < 2) {
      return;
    }
    announce('search_loading');

    // Debounce to avoid excessive searches while typing
    debounceTimer = setTimeout(async () => {
      try {
        const filter = splitQuery(query);
        const questions = questionMatches(filter);
        // The curated question list and the practice index can both work
        // when Pagefind and the fallback page index are unavailable.
        const [pages, index] = await Promise.all([
          searchPages(filter).then(entries => ({ entries }), error => ({ error })),
          loadPracticeIndex()
        ]);
        if (searchId !== currentSearchId) return;
        let practice;
        try {
          practice = practiceMatch(index, filter);
        } catch {
          // A stale optional index must not take away site search.
          practiceReady = null;
        }
        if (pages.error && !questions.length && !practice) throw pages.error;
        renderResults(rankResults(pages.entries || [], filter, questions), practice);
        renderedQuery = query;
        searchResults.scrollTop = 0;
        if (restore && document.activeElement === searchInput) restoreResultPosition(restore);
      } catch (e) {
        console.error('Search error:', e);
        if (searchId !== currentSearchId) return;
        searchResults.style.display = 'none';
        announce('search_error');
      }
    }, restore ? 0 : 200);
  }

  searchInput.addEventListener('input', () => runSearch(searchInput.value.trim()));

  function restoreResultPosition({ href, scrollTop }) {
    const link = Array.from(searchResults.querySelectorAll('a.list-group-item'))
      .find(item => item.href === href);
    link?.focus({ preventScroll: true });
    searchResults.scrollTop = scrollTop;
    if (link) {
      const result = link.getBoundingClientRect();
      const viewport = searchResults.getBoundingClientRect();
      if (result.bottom <= viewport.top || result.top >= viewport.bottom) {
        link.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      }
    }
  }

  // Some IMEs omit isComposing on the key that selects or dismisses a candidate.
  let composing = false;
  document.addEventListener('compositionstart', () => { composing = true; }, true);
  document.addEventListener('compositionend', () => { composing = false; }, true);
  function imeKey(event) {
    return composing || event.isComposing || event.keyCode === 229;
  }

  // Links receive real focus so keyboard and assistive-technology users agree.
  searchInput.addEventListener('keydown', function(e) {
    if (imeKey(e)) return;
    // Search inputs otherwise consume Escape to clear text before the dialog sees it.
    if (e.key === 'Escape' && dialog?.open) {
      e.preventDefault();
      dialog.close();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (e.key === 'Enter' && statusKey === 'search_error') {
      e.preventDefault();
      runSearch(searchInput.value.trim());
      return;
    }
    const items = searchResults.querySelectorAll('a.list-group-item');
    if (!items.length || searchResults.style.display === 'none') return;
    // Empty-state links are suggestions. They need an explicit selection.
    if (e.key === 'Enter' && statusKey !== 'no_matches') {
      e.preventDefault();
      items[0].click();
    } else if (e.key === 'ArrowDown' || e.key === 'PageDown') {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault();
      items[items.length - 1].focus();
    }
  });
  searchResults.addEventListener('keydown', function(e) {
    if (imeKey(e) || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (!['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(e.key)) return;
    const items = Array.from(searchResults.querySelectorAll('a.list-group-item'));
    const index = items.indexOf(document.activeElement);
    if (index < 0) return;
    e.preventDefault();
    const step = e.key.endsWith('Down') ? 1 : -1;
    if (e.key.startsWith('Arrow')) {
      (items[index + step] || searchInput).focus();
    } else if (e.key.startsWith('Page')) {
      // Native scrolling leaves Enter bound to a link above/below the viewport.
      const start = items[index].getBoundingClientRect().top;
      let next = index;
      while (items[next + step] && Math.abs(items[next].getBoundingClientRect().top - start) < searchResults.clientHeight) {
        next += step;
      }
      items[next].focus();
    } else {
      items[e.key === 'Home' ? 0 : items.length - 1].focus();
    }
  });

  let opener;
  let samePageTarget;
  const launchers = dialog ? Array.from(document.querySelectorAll('[data-open-search]')) : [];
  const fallbackLauncher = () => launchers.find(button => button.getClientRects().length && !button.closest('[inert]'));

  function fitSearchViewport() {
    if (!dialog.open || !window.visualViewport) return;
    dialog.style.setProperty('--search-viewport-height', `${window.visualViewport.height}px`);
    dialog.style.setProperty('--search-viewport-top', `${window.visualViewport.offsetTop}px`);
  }

  function openSearch(trigger) {
    opener = trigger;
    if (!dialog.open) dialog.showModal();
    fitSearchViewport();
    searchInput.focus();
    searchInput.select();
  }

  function sectionTarget(hash) {
    let id = hash.slice(1);
    try { id = decodeURIComponent(id); } catch { /* Preserve literal percent signs in IDs. */ }
    return id ? document.getElementById(id) : document.querySelector('h1');
  }

  function focusSection(target) {
    window.toggleTOC?.(false);
    if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  function showSection(target) {
    if (dialog.open) {
      samePageTarget = target;
      dialog.close();
    } else if (target) {
      focusSection(target);
    }
  }

  function restoreSearch() {
    const saved = history.state?.academicSearch;
    if (!saved) {
      // Other components also push history entries. Only restore our own destinations.
      if (history.state?.academicSearchSection === location.href) showSection(sectionTarget(location.hash));
      return;
    }
    samePageTarget = null;
    if (dialog.open && renderedQuery === saved.query) {
      restoreResultPosition(saved);
      return;
    }
    openSearch(launchers[saved.launcherIndex] || fallbackLauncher());
    searchInput.value = saved.query;
    runSearch(saved.query, saved);
  }

  if (dialog) {
    dialog.addEventListener('cancel', event => { if (composing) event.preventDefault(); });
    window.visualViewport?.addEventListener('resize', fitSearchViewport);
    window.visualViewport?.addEventListener('scroll', fitSearchViewport);
    window.addEventListener('pageshow', event => {
      if (event.persisted || performance.getEntriesByType('navigation')[0]?.type === 'back_forward') {
        restoreSearch();
      }
    });
    window.addEventListener('popstate', restoreSearch);
    searchResults.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest('a.list-group-item');
      if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download') || !renderedQuery) return;
      const academicSearch = {
        query: renderedQuery,
        href: link.href,
        scrollTop: searchResults.scrollTop,
        launcherIndex: launchers.indexOf(opener)
      };
      history.replaceState({ ...history.state, academicSearch }, '');
      const destination = new URL(link.href);
      if (destination.pathname === location.pathname && destination.search === location.search) {
        // A repeated fragment emits no hashchange. Close the modal and restore
        // the reading position explicitly, keeping Back available for results.
        const target = sectionTarget(destination.hash);
        if (!target) return;
        event.preventDefault();
        const state = { ...history.state, academicSearchSection: destination.href };
        delete state.academicSearch;
        history.pushState(state, '', destination.href);
        showSection(target);
      }
    });
    launchers.forEach(button => {
      button.hidden = false;
      button.addEventListener('click', () => {
        openSearch(button);
        if (button.hasAttribute('data-search-from-toc')) {
          searchInput.value = document.getElementById('tocSearch').value;
          runSearch(searchInput.value.trim());
        }
      });
    });
    // Open shared unit links without writing typed queries to the URL.
    function openUnitSearch() {
      const code = /^#search=([a-z]{2}\d{2})$/i.exec(location.hash)?.[1];
      // Back fires popstate before hashchange. A restored query may differ
      // from the shared unit code that originally opened the dialog.
      if (!code || (dialog.open && history.state?.academicSearch)) return;
      openSearch(fallbackLauncher());
      searchInput.value = code.toUpperCase();
      runSearch(searchInput.value);
    }
    window.addEventListener('hashchange', openUnitSearch);
    openUnitSearch();
    // The directory has a full-width search field near the top. Keep just
    // one visible launcher and leave the toolbar control alone while focused.
    if ('IntersectionObserver' in window) {
      const field = document.querySelector('.search-launch[data-open-search]');
      const icon = document.querySelector('.site-nav [data-open-search]');
      if (field && icon) {
        const observer = new IntersectionObserver(([entry]) => {
          icon.classList.toggle('search-in-view', entry.intersectionRatio >= 0.5);
        }, { rootMargin: '-64px 0px 0px', threshold: 0.5 });
        observer.observe(field);
      }
    }
    document.getElementById('search-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => {
      // A rapid Back can reopen the dialog before the queued close event fires.
      if (dialog.open) return;
      composing = false;
      clearTimeout(debounceTimer);
      ++currentSearchId;
      renderedQuery = '';
      statusKey = '';
      if (history.state?.academicSearch) {
        const state = { ...history.state };
        delete state.academicSearch;
        history.replaceState(state, '');
      }
      searchResults.style.display = 'none';
      if (status) status.textContent = '';
      searchInput.value = '';
      if (/^#search=[a-z]{2}\d{2}$/i.test(location.hash)) history.replaceState(history.state, '', location.pathname + location.search);
      if (samePageTarget) {
        const target = samePageTarget;
        samePageTarget = null;
        focusSection(target);
        return;
      }
      // A drawer can close while search is open, making its old focus target inert.
      const available = opener?.getClientRects().length && !opener.closest('[inert]');
      const fallback = opener?.hasAttribute?.('data-search-from-toc')
        ? document.getElementById('tocToggle') : fallbackLauncher();
      (available ? opener : fallback)?.focus();
    });
  }

  // Native dialog handles Escape, background isolation and the Tab focus loop.
  document.addEventListener('keydown', function(e) {
    if (imeKey(e)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (dialog && !dialog.open) openSearch(document.activeElement);
    }
  });
})();
