---
layout: null
---
(function () {
  'use strict';
  const config = {% include site-language-data.json %};
  const root = document.documentElement;
  const valid = language => language === 'en' || language === 'zh-CN';
  const pageLanguage = root.lang === 'zh-CN' ? 'zh-CN' : 'en';
  const errorUI = document.getElementById('error-page-ui')?.textContent;
  const errorText = errorUI && JSON.parse(errorUI);

  const normalize = path => path.replace(/\/index\.html$/, '/').replace(/([^/.])$/, '$1/');
  const pairs = new Map();
  for (const pair of config.pairs) {
    const en = new URL(pair.en, location.href);
    const zh = new URL(pair['zh-CN'], location.href);
    if (en.origin !== location.origin || zh.origin !== location.origin) continue;
    pairs.set(normalize(en.pathname), pair);
    pairs.set(normalize(zh.pathname), pair);
  }
  // An explicit translated URL governs both its content and its interface.
  const pagePath = normalize(location.pathname);
  const paired = !errorText && pairs.has(pagePath);
  function preferredLanguage(fallback) {
    if (paired) return pageLanguage;
    try {
      const saved = localStorage.getItem('site-language');
      if (valid(saved)) return saved;
    } catch { /* A blocked preference must not prevent navigation. */ }
    return fallback;
  }
  let language = preferredLanguage(errorText && pagePath.startsWith('/zh/') ? 'zh-CN' : pageLanguage);

  function localizedHref(href, selected) {
    if (!href || href.startsWith('#')) return href;
    const url = new URL(href, location.href);
    if (url.origin !== location.origin) return href;
    const pair = pairs.get(normalize(url.pathname));
    if (!pair) return href;
    const target = new URL(pair[selected], location.href);
    // An article can link to a section available only in its other edition.
    // Do not turn that link into a dead fragment on this very page.
    if (url.hash && normalize(target.pathname) === pagePath && normalize(url.pathname) !== pagePath &&
        document.getElementById('content-container')) {
      let id = url.hash.slice(1);
      try { id = decodeURIComponent(id); } catch { /* Literal percent sign. */ }
      if (!document.getElementById(id)) return href;
    }
    target.search = url.search;
    target.hash = url.hash;
    return target.href;
  }

  // Check IDs in the actual translated page without fetching an extra copy of it.
  // Only the immediately following, matching navigation may use the parent list.
  const positionKey = 'academic-language-position';
  function readingHref(href) {
    const ids = window.readingSectionIds?.();
    if (!ids) return href;
    const url = new URL(href, location.href);
    url.hash = ids[0] || '';
    if (!ids.length) return url.href;
    try {
      sessionStorage.setItem(positionKey, JSON.stringify({ path: url.pathname, hash: url.hash, ids }));
    } catch { /* The direct section link still works without storage. */ }
    return url.href;
  }

  function restoreReadingPosition() {
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem(positionKey));
      sessionStorage.removeItem(positionKey);
    } catch { return; }
    const content = document.getElementById('content-container');
    if (!content || !saved || saved.path !== location.pathname || saved.hash !== location.hash || !Array.isArray(saved.ids)) return;
    const target = saved.ids.map(id => document.getElementById(id))
      .find(el => el && content.contains(el) && !el.closest('[hidden]'));
    const url = new URL(location.href);
    url.hash = target?.id || '';
    if (url.href === location.href) return;
    history.replaceState(history.state, '', url.href);
    target?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  function text(key) {
    return errorText?.[language]?.[key] || config.ui[language][key] || config.ui.en[key] || '';
  }

  function apply() {
    root.dataset.uiLanguage = language;
    if (errorText) {
      root.lang = language;
      document.title = text('missing_title') + ' | ' + text('site_title');
    }
    document.querySelectorAll('[data-site-ui]').forEach(element => { element.lang = language; });
    for (const [marker, attribute] of [['data-ui', null], ['data-ui-aria', 'aria-label'], ['data-ui-title', 'title'], ['data-ui-placeholder', 'placeholder'], ['data-ui-alt', 'alt']]) {
      document.querySelectorAll('[' + marker + ']').forEach(element => {
        const value = text(element.getAttribute(marker));
        if (!value) return;
        element.lang = language;
        if (attribute) element.setAttribute(attribute, value);
        else element.textContent = value;
      });
    }
    document.querySelectorAll('a[href]').forEach(link => {
      if (link.hasAttribute('hreflang') || link.hasAttribute('download') || link.hasAttribute('data-language-explicit')) return;
      // Timetable and filter controls update existing links between UI refreshes.
      const href = link.getAttribute('href');
      const target = localizedHref(href, language);
      if (target !== href) link.href = target;
    });
    const select = document.getElementById('siteLanguage');
    // On translated pages the selector names the content actually being read.
    if (select) select.value = paired ? pageLanguage : language;
    const fallback = document.getElementById('languageSwitch');
    if (fallback) fallback.hidden = !!select;
  }

  window.siteLanguage = { text, apply, readingHref, questions: config.questions, originals: config.originals };
  function init() {
    restoreReadingPosition();
    apply();
    const select = document.getElementById('siteLanguage');
    if (!select) return;
    if (errorText) {
      // The error page itself is available in both languages at the failed URL.
      document.getElementById('siteLanguageScope')?.remove();
      select.removeAttribute('aria-describedby');
    }
    select.hidden = false;
    window.addEventListener?.('pageshow', event => {
      if (!event.persisted && window.performance?.getEntriesByType('navigation')[0]?.type !== 'back_forward') return;
      // Browsers may restore an old form value after pageshow, without a change event.
      setTimeout(() => {
        const current = preferredLanguage(language);
        if (language !== current) {
          language = current;
          apply();
        } else select.value = current;
      }, 0);
    });
    select.addEventListener('change', () => {
      if (!valid(select.value)) return;
      language = select.value;
      try { localStorage.setItem('site-language', language); } catch (e) { /* Session choice still works. */ }
      const target = paired ? localizedHref(location.href, language) : location.href;
      const destination = target !== location.href ? readingHref(target) : target;
      apply();
      if (destination !== location.href) location.assign(destination);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
