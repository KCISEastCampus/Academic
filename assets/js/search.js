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

  let pagefind = null;

  // Lazy-load Pagefind (built by CI after Jekyll build)
  function loadPagefind() {
    if (pagefind) return Promise.resolve(pagefind);

    return import(/* webpackIgnore: true */ '/pagefind/pagefind.js')
      .then(mod => {
        pagefind = mod.default || mod;
        return pagefind;
      })
      .catch(err => {
        console.error('Pagefind failed to load:', err);
        return null;
      });
  }

  // Fallback: simple client-side filter (if Pagefind index unavailable)
  function fallbackSearch(query, searchData) {
    const q = query.toLowerCase().trim();
    return searchData
      .filter(item => (item.lang || 'en') === pageLanguage && (
        (item._lowerTitle && item._lowerTitle.includes(q)) ||
        (item._lowerContent && item._lowerContent.includes(q))
      ))
      .slice(0, 10)
      .map(item => ({ title: item.title, url: item.url, section: item.section, excerpt: item.description || item.content }));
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

  function renderResults(results) {
    searchResults.innerHTML = '';
    const matches = results.map(result => ({ ...result, url: resultUrl(result.url) })).filter(result => result.url);
    announce(matches.length ? 'search_count' : 'no_matches', matches.length);

    if (!matches.length) {
      searchResults.style.display = 'block';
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
      // Keep the title, excerpt and destination from the same indexed page.
      item.setAttribute('data-language-explicit', '');
      item.classList.add('list-group-item', 'list-group-item-action');

      const title = document.createElement('div');
      title.classList.add('fw-bold');
      title.textContent = result.title;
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
        snippet.classList.add('d-block');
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
        let results;
        const pf = await loadPagefind();
        if (pf) {
          const search = await pf.search(query);
          const resultPromises = search.results
            .slice(0, 10)
            .map(result => result.data());
          const dataResults = await Promise.all(resultPromises);

          results = dataResults.map(data => ({
            title: data.meta.title,
            url: data.url,
            section: data.meta.section,
            excerpt: data.meta.description || data.excerpt || ''
          }));
        } else {
          await loadSearchData();
          results = fallbackSearch(query, searchData || []);
        }
        if (searchId !== currentSearchId) return;
        renderResults(results);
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

  // Links receive real focus so keyboard and assistive-technology users agree.
  searchInput.addEventListener('keydown', function(e) {
    // Search inputs otherwise consume Escape to clear text before the dialog sees it.
    if (e.key === 'Escape' && dialog?.open) {
      e.preventDefault();
      dialog.close();
      return;
    }
    const items = searchResults.querySelectorAll('a.list-group-item');
    if (!items.length || searchResults.style.display === 'none') return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[items.length - 1].focus();
    }
  });
  searchResults.addEventListener('keydown', function(e) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = Array.from(searchResults.querySelectorAll('a.list-group-item'));
    const index = items.indexOf(document.activeElement);
    if (index < 0) return;
    e.preventDefault();
    const next = items[index + (e.key === 'ArrowDown' ? 1 : -1)];
    (next || searchInput).focus();
  });

  let opener;
  const launchers = dialog ? Array.from(document.querySelectorAll('[data-open-search]')) : [];
  const fallbackLauncher = () => launchers[0];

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

  function restoreSearch() {
    const saved = history.state?.academicSearch;
    if (!saved) return;
    if (dialog.open && renderedQuery === saved.query) {
      restoreResultPosition(saved);
      return;
    }
    openSearch(launchers[saved.launcherIndex] || fallbackLauncher());
    searchInput.value = saved.query;
    runSearch(saved.query, saved);
  }

  if (dialog) {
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
      if (destination.pathname === location.pathname && destination.search === location.search && destination.hash !== location.hash) {
        // Let the browser update the fragment before closing for this in-page navigation.
        window.addEventListener('hashchange', () => dialog.close(), { once: true });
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
    document.getElementById('search-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => {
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
      // A drawer can close while search is open, making its old focus target inert.
      const available = opener?.getClientRects().length && !opener.closest('[inert]');
      const fallback = opener?.hasAttribute?.('data-search-from-toc')
        ? document.getElementById('tocToggle') : fallbackLauncher();
      (available ? opener : fallback)?.focus();
    });
  }

  // Native dialog handles Escape, background isolation and the Tab focus loop.
  document.addEventListener('keydown', function(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (dialog && !dialog.open) openSearch(document.activeElement);
    }
  });
})();
