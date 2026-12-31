---
layout: null
---
(function () {
  'use strict';
  const config = {% include site-language-data.json %};
  const root = document.documentElement;
  const valid = language => language === 'en' || language === 'zh-CN';
  let language = root.lang === 'zh-CN' ? 'zh-CN' : 'en';
  try {
    const saved = localStorage.getItem('site-language');
    if (valid(saved)) language = saved;
  } catch (e) { /* Keep the static page usable when storage is blocked. */ }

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
  if (pairs.has(normalize(location.pathname))) language = root.lang === 'zh-CN' ? 'zh-CN' : 'en';

  function localizedHref(href, selected) {
    if (!href || href.startsWith('#')) return href;
    const url = new URL(href, location.href);
    if (url.origin !== location.origin) return href;
    const pair = pairs.get(normalize(url.pathname));
    if (!pair) return href;
    const target = new URL(pair[selected], location.href);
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
    return config.ui[language][key] || config.ui.en[key] || '';
  }

  function apply() {
    root.dataset.uiLanguage = language;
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
      if (!link.dataset.languageHref) link.dataset.languageHref = link.getAttribute('href');
      link.href = localizedHref(link.dataset.languageHref, language);
    });
    const select = document.getElementById('siteLanguage');
    // On translated pages the selector names the content actually being read.
    if (select) select.value = pairs.has(normalize(location.pathname)) ? root.lang : language;
    const fallback = document.getElementById('languageSwitch');
    if (fallback) fallback.hidden = !!select;
  }

  window.siteLanguage = { text, apply, readingHref, questions: config.questions };
  function init() {
    restoreReadingPosition();
    apply();
    const select = document.getElementById('siteLanguage');
    if (!select) return;
    select.hidden = false;
    select.addEventListener('change', () => {
      if (!valid(select.value)) return;
      language = select.value;
      try { localStorage.setItem('site-language', language); } catch (e) { /* Session choice still works. */ }
      const target = localizedHref(location.href, language);
      const destination = target !== location.href ? readingHref(target) : target;
      apply();
      if (destination !== location.href) location.assign(destination);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
