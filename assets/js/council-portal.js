(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const zh = document.documentElement.lang === 'zh-CN';
  const t = (cn, en) => zh ? cn : en;

  async function getJSON(url, options = {}) {
    const controller = new AbortController();
    const limit = setTimeout(() => controller.abort(), 9000);
    try {
      const result = await fetch(url, { cache: 'no-store', signal: controller.signal, ...options });
      if (!result.headers.get('content-type')?.includes('application/json')) throw Error('unavailable');
      const json = await result.json();
      if (!result.ok) throw Error(json.error || 'unavailable');
      return json;
    } finally { clearTimeout(limit); }
  }

  const feature = $('[data-forum]');
  if (feature) {
    const state = $('.sc-state');
    let sequence = 0;
    function render(mode, mask) {
      // The survey reports a bit for each session. Dates provide an offline fallback.
      for (const day of document.querySelectorAll('[data-until]')) {
        const active = mask === undefined ? Date.now() < Date.parse(day.dataset.until) : Boolean(mask & Number(day.dataset.mask));
        day.querySelector('small').hidden = active;
      }
      const open = mode === 'available';
      const finished = mode === 'closed' || mode === 'published';
      feature.dataset.mode = mode;
      state.textContent = state.dataset[mode];
      $('[data-ask]').hidden = !open;
      $('[data-info]').hidden = !open;
      $('[data-first-note]').hidden = Date.now() >= Date.parse(feature.dataset.first);
      $('[data-pitch]').hidden = finished;
      $('[data-after]').hidden = !finished;
      $('[data-unavailable]').hidden = mode !== 'unknown';
      $('[data-details]').className = open || mode === 'published' ? 'sc-link' : 'sc-button';
    }
    async function refresh() {
      const current = ++sequence;
      if ($('[data-recap]')?.getAttribute('href')?.trim()) return render('published', 0);
      if (Date.now() >= Date.parse(feature.dataset.end)) return render('closed', 0);
      try {
        const status = await getJSON(feature.dataset.statusUrl);
        if (current !== sequence) return;
        const {open, paused, mask} = status;
        if (typeof open !== 'boolean' || typeof paused !== 'boolean' ||
            !Number.isInteger(mask) || mask < 0 || mask > 15) throw Error('invalid');
        render(!mask ? 'closed' : paused ? 'paused' : open ? 'available' : 'unknown', mask);
      } catch { if (current === sequence) render('unknown'); }
    }
    refresh();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    window.addEventListener('pageshow', e => { if (e.persisted) refresh(); });
    setInterval(() => { if (!document.hidden) refresh(); }, 60000);
  }

  const filters = $('.sc-filters');
  if (filters) {
    const tabs = [...filters.querySelectorAll('button')];
    const articles = [...document.querySelectorAll('[data-tags]')];
    const apply = () => {
      const selected = tabs.find(tab => tab.id === location.hash.slice(1)) || tabs[0];
      for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab === selected));
      for (const article of articles) {
        article.hidden = selected.id !== 'all' && !article.dataset.tags.split(' ').includes(selected.id);
      }
      const count = articles.filter(article => !article.hidden).length;
      $('[data-results]').textContent = t(count + ' 篇动态', count + (count === 1 ? ' story' : ' stories'));
    };
    for (const tab of tabs) {
      tab.addEventListener('click', () => {
        if (tab.getAttribute('aria-pressed') === 'true') return;
        history.pushState(null, '', '#' + tab.id);
        apply();
      });
    }
    filters.hidden = false;
    apply();
    window.addEventListener('hashchange', apply);
    window.addEventListener('popstate', apply);
  }

  const copy = $('[data-copy]');
  if (copy) {
    const label = copy.querySelector('span');
    const initial = label.textContent;
    let reset;
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(copy.dataset.copy);
        label.textContent = copy.dataset.copied;
      } catch {
        const range = document.createRange();
        range.selectNodeContents(copy.previousElementSibling);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        label.textContent = copy.dataset.manual;
      }
      clearTimeout(reset);
      reset = setTimeout(() => { label.textContent = initial; }, 3500);
    });
  }

  const form = $('[data-box]');
  if (!form) return;
  const url = '/student-council/api/feedback';
  const kind = $('#sc-kind');
  const input = $('#sc-message');
  const note = $('[data-message]');
  const button = form.querySelector('button');
  const fresh = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2,'0')).join('');
  let receipt = fresh();
  const topic = new URLSearchParams(location.search).get('topic');
  if ([...kind.options].some(o => o.value === topic)) kind.value = topic;

  async function connect() {
    $('[data-offline]').hidden = true;
    note.textContent = t('正在连接意见箱…','Connecting…');
    try {
      const state = await getJSON(url);
      if (state.open !== true) throw Error('unavailable');
      form.hidden = false;
      $('[data-preview]').hidden = !state.preview;
    } catch { $('[data-offline]').hidden = false; }
    note.textContent = '';
  }
  $('[data-retry]').addEventListener('click', connect);
  connect();
  form.addEventListener('input', () => {
    receipt = fresh();
    note.textContent = '';
    $('[data-count]').textContent = input.value.length + ' / 800';
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (button.disabled) return;
    const message = input.value.trim();
    if (!message) {
      note.textContent = t('请写下你的建议。','Please write a suggestion.');
      input.focus();
      return;
    }
    button.disabled = kind.disabled = input.disabled = true;
    note.textContent = t('正在提交…','Sending…');
    try {
      const result = await getJSON(url, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ receipt, topic:kind.value, message })
      });
      if (result.ok !== true) throw Error('unavailable');
      form.hidden = true;
      input.value = '';
      $('[data-count]').textContent = '0 / 800';
      receipt = fresh();
      note.textContent = '';
      $('[data-sent]').hidden = false;
      $('[data-sent] h3').focus();
    } catch (err) {
      const errors = {
        contact:t('请删去联系方式和学号后再试。','Remove contact details and student IDs.'),
        invalid:t('请检查内容，最多 800 个字符。','Check your message. Use up to 800 characters.'),
        rate:t('提交较多，请一分钟后重试。','Please try again in one minute.')
      };
      note.textContent = errors[err.message] || t('未能确认提交。请保留本页并重试。','Could not confirm delivery. Keep this page open and try again.');
    } finally { button.disabled = kind.disabled = input.disabled = false; }
  });
  $('[data-again]').addEventListener('click', () => {
    $('[data-sent]').hidden = true;
    form.hidden = false;
    input.focus();
  });
})();
