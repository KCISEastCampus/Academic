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

  function announce(key, count) {
    if (status) status.textContent = message(key).replace('%count%', count);
  }

  const units = JSON.parse(document.getElementById('study-units')?.textContent || '{}');
  const resultLimit = 10;

  function splitQuery(query) {
    const code = query.match(/(?<![a-z0-9])[a-z]{2}\d{2}(?![a-z0-9])/i)?.[0];
    const unit = code?.toUpperCase();
    if (!units[unit]) return { text: query };
    return { unit, text: query.replace(code, ' ').replace(/\s+/g, ' ').trim() };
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

  function exactTopic(topics, query) {
    for (const [id, topic] of Object.entries(topics || {})) {
      const terms = topic.terms.find(pair => pair.some(term => term.toLowerCase() === query));
      if (terms) return { id, title: topic.title, terms };
    }
  }

  // Prefer a definition or unit heading to an incidental mention in an exercise.
  function rankResults(entries, { text, unit }) {
    const q = text.toLowerCase();
    const showSources = /来源|出处|大纲|参考资料|sources?|references?|specification/.test(q);
    const candidates = [];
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
      const parts = entry.parts?.filter(part => part.anchor &&
        (showSources || !/^sources?(?:-|$)/.test(part.anchor.id)));
      const match = parts?.find(part => part.title.toLowerCase().includes(q));
      const part = !titleMatch && (match || parts?.find(part =>
        part.plain_excerpt?.toLowerCase().includes(q)));
      const heading = topic || part;
      if (heading) url.hash = topic ? topic.id : part.anchor.id;

      const section = [entry.section, entry.unit, heading?.title]
        .filter(label => label && label !== entry.title).join(' · ');
      const relevance = topic ? 4 : titleMatch ? 3 : match ? 2 : part ? 1 : 0;
      candidates.push({
        key, lang, title: entry.title, url: url.href, section,
        excerpt: topic?.terms.length > 1 ? topic.terms.join(' · ') : entry.description || entry.excerpt || entry.content,
        course: !!entry.section, relevance, position: Number(entry.position) || Infinity,
        preferred: lang === pageLanguage
      });
    }

    // Stable sort preserves Pagefind's relevance among equally useful matches.
    candidates.sort((a, b) => b.course - a.course || b.relevance - a.relevance ||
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
        const search = await pf.search(text || null, unit ? { filters: { unit } } : {});
        // A code alone has no relevance order. Sort the whole unit (both languages)
        // by the lesson sequence before applying the display limit.
        const hits = unit && !text ? search.results : search.results.slice(0, 2 * resultLimit);
        return await Promise.all(hits.map(async result => {
          const { meta, sub_results, url, excerpt } = await result.data();
          return {
            title: meta.title, url, lang: meta.language, section: meta.section,
            unit: meta.unit, position: meta.position, topics: meta.topics && JSON.parse(meta.topics),
            parts: sub_results, description: meta.description, excerpt
          };
        }));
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

  function renderResults(ranked) {
    searchResults.innerHTML = '';
    const matches = ranked.slice(0, resultLimit);
    const countKey = ranked.length > resultLimit ? 'search_limit' : 'search_count';
    announce(matches.length ? countKey : 'no_matches', matches.length);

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
      const item = document.createElement('a');
      item.href = result.url;
      item.lang = result.lang;
      // Keep the title, excerpt and destination from the same indexed page.
      item.setAttribute('data-language-explicit', '');
      item.classList.add('list-group-item', 'list-group-item-action');

      const title = document.createElement('div');
      title.classList.add('fw-bold');
      title.textContent = result.title;
      if (result.lang !== pageLanguage) {
        const language = document.createElement('span');
        language.classList.add('search-result-language');
        language.textContent = result.lang === 'zh-CN' ? '中文' : 'English';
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
      if (excerpt) {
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
        const entries = await searchPages(filter);
        if (searchId !== currentSearchId) return;
        renderResults(rankResults(entries, filter));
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
    const items = searchResults.querySelectorAll('a.list-group-item');
    if (!items.length || searchResults.style.display === 'none') return;
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      items[0].click();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[items.length - 1].focus();
    }
  });
  searchResults.addEventListener('keydown', function(e) {
    if (imeKey(e)) return;
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = Array.from(searchResults.querySelectorAll('a.list-group-item'));
    const index = items.indexOf(document.activeElement);
    if (index < 0) return;
    e.preventDefault();
    const next = items[index + (e.key === 'ArrowDown' ? 1 : -1)];
    (next || searchInput).focus();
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
      if (history.state?.academicSearch) {
        const state = { ...history.state };
        delete state.academicSearch;
        history.replaceState(state, '');
      }
      searchResults.style.display = 'none';
      if (status) status.textContent = '';
      searchInput.value = '';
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
