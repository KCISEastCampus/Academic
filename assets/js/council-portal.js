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

  const filters = $('.sc-filters');
  if (filters) {
    const tabs = [...filters.querySelectorAll('button')];
    const articles = [...document.querySelectorAll('[data-tags]')];
    const apply = () => {
      const selected = tabs.find(tab => tab.id === location.hash.slice(1)) || tabs[0];
      for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab === selected));
      for (const article of articles) {
        article.hidden = selected.id !== 'all' && !article.dataset.tags.split(' ').includes(selected.id);
        const link = article.querySelector('.news-title a');
        const target = new URL(link.href);
        if (selected.id === 'all') target.searchParams.delete('filter');
        else target.searchParams.set('filter', selected.id);
        link.href = target.href;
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
    // A skip link should move focus without replacing the active filter fragment.
    $('.skip-link')?.addEventListener('click', event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
      if (tabs[0].getAttribute('aria-pressed') === 'true') return;
      event.preventDefault();
      const main = $('#main-content');
      main.focus({ preventScroll: true });
      main.scrollIntoView();
    });
    filters.hidden = false;
    apply();
    window.addEventListener('hashchange', apply);
    window.addEventListener('popstate', apply);
  }

  // A deadline or a status refresh can remove the link being used by the keyboard.
  const actions = $('.sc-event-actions');
  actions?.addEventListener('focusout', event => {
    if (event.relatedTarget || !event.target.closest('[hidden]')) return;
    const next = [...actions.querySelectorAll('a[href]')].find(link => !link.closest('[hidden]'));
    next?.focus();
  });

  // Keep the original file links usable without dialog support. Only load
  // the lightweight previews here, even when paging through the full set.
  for (const gallery of document.querySelectorAll('.sc-gallery')) {
    const viewer = gallery.querySelector('dialog');
    if (!viewer?.showModal) continue;
    const photos = [...gallery.querySelectorAll('figure a')];
    const preview = viewer.querySelector('img');
    const caption = viewer.querySelector('[role="status"]');
    let current = 0;
    preview.addEventListener('error', () => {
      if (!preview.complete || preview.naturalWidth) return;
      caption.textContent += t(' · 预览加载失败，可打开原图。', ' · Preview unavailable. Try opening the original.');
    });
    function show(index) {
      current = (index + photos.length) % photos.length;
      const link = photos[current];
      const image = link.querySelector('img');
      preview.src = image.src;
      viewer.querySelector('[data-original]').href = link.href;
      caption.textContent = (current + 1) + ' / ' + photos.length + ' · ' + image.alt;
    }
    photos.forEach((link, index) => {
      link.setAttribute('aria-haspopup', 'dialog');
      link.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
        event.preventDefault();
        show(index);
        viewer.showModal();
      });
    });
    viewer.querySelector('[data-close]').addEventListener('click', () => viewer.close());
    viewer.querySelector('[data-prev]').addEventListener('click', () => show(current - 1));
    viewer.querySelector('[data-next]').addEventListener('click', () => show(current + 1));
    viewer.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'ArrowLeft') show(current - 1);
      if (event.key === 'ArrowRight') show(current + 1);
    });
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
  const study = $('#sc-study');
  const context = $('[data-context]');
  const counter = $('[data-count]');
  const defaultPrompt = input.placeholder;
  const limitMessage = t('请缩短建议或取消附带讲义，合计最多 800 字。', 'Shorten your message or remove the lesson label. The combined limit is 800 characters.');

  function selectedLesson() {
    return (kind.value === 'academic' || kind.value === 'correction') && study.value
      ? study.selectedOptions[0] : null;
  }

  function lessonLabel() {
    const lesson = selectedLesson();
    return lesson ? '[' + lesson.textContent.trim() + ']\n' : '';
  }

  function updateCount() {
    const total = lessonLabel().length + input.value.length;
    counter.textContent = total + ' / 800';
    counter.classList.toggle('over-limit', total > 800);
    input.setAttribute('aria-invalid', String(total > 800));
    // Announce crossing the combined limit once, without reading out every keystroke.
    if (total > 800 && !form.hidden && !note.textContent) note.textContent = limitMessage;
    if (total <= 800 && note.textContent === limitMessage) note.textContent = '';
  }

  function updateContext() {
    $('[data-study-choice]').hidden = !['academic','correction'].includes(kind.value);
    const lesson = selectedLesson();
    context.hidden = !lesson;
    $('#sc-study-note').hidden = !lesson;
    $('[data-label-preview]').textContent = lessonLabel().trim();
    if (lesson) {
      study.setAttribute('aria-describedby', 'sc-study-note');
      $('[data-lesson-title]').textContent = lesson.dataset.title;
      $('[data-lesson-read]').href = lesson.dataset.read;
      $('[data-lesson-check]').href = lesson.dataset.check;
    } else {
      study.removeAttribute('aria-describedby');
    }
    input.placeholder = kind.value === 'academic'
      ? t('我试过……，但从这一步开始不明白……', 'I tried … and got stuck at …')
      : kind.value === 'correction'
        ? t('哪一段需要修正？你认为应该怎样改？', 'Which part needs correcting? What should it say?')
        : kind.value === 'other'
          ? t('你遇到了什么？希望学生会怎样改进？', 'What happened, and what would you like us to change?')
          : defaultPrompt;
    updateCount();
  }

  // Each history entry owns its topic and lesson. The browser can restore controls
  // after traversal without firing input. Leave the draft itself to the browser.
  function restoreContext() {
    const params = new URLSearchParams(location.search);
    const choice = (select, key) => [...select.options].find(o => o.value === params.get(key)) || select.options[0];
    const topic = choice(kind, 'topic').value;
    const lesson = choice(study, 'study').value;
    if (kind.value !== topic || study.value !== lesson) {
      kind.value = topic;
      study.value = lesson;
      receipt = fresh();
      if (!form.hidden && !button.disabled) note.textContent = '';
    }
    updateContext();
  }
  restoreContext();
  for (const event of ['pageshow', 'popstate']) {
    window.addEventListener(event, () => setTimeout(restoreContext, 0));
  }

  function changeLesson() {
    updateContext();
    // Keep a language switch on the selected lesson, even after removing a label.
    const url = new URL(location.href);
    url.searchParams.set('topic', kind.value);
    if (selectedLesson()) url.searchParams.set('study', study.value);
    else url.searchParams.delete('study');
    history.replaceState(history.state, '', url);
  }
  kind.addEventListener('change', changeLesson);
  study.addEventListener('change', changeLesson);

  async function connect(retrying = false) {
    $('[data-offline]').hidden = true;
    note.textContent = t('正在连接意见箱…','Connecting…');
    try {
      const state = await getJSON(url);
      if (state.open !== true) throw Error('unavailable');
      form.hidden = false;
      $('[data-preview]').hidden = !state.preview;
      if (retrying) kind.focus();
    } catch {
      $('[data-offline]').hidden = false;
      if (retrying) $('[data-retry]').focus();
    }
    note.textContent = '';
    updateCount();
  }
  $('[data-retry]').addEventListener('click', () => connect(true));
  connect();
  form.addEventListener('input', () => {
    receipt = fresh();
    if (note.textContent !== limitMessage) note.textContent = '';
    updateCount();
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (button.disabled) return;
    if (!input.value.trim()) {
      note.textContent = t('请写下你的建议。','Please write a suggestion.');
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    if (lessonLabel().length + input.value.length > 800) {
      note.textContent = limitMessage;
      input.focus();
      return;
    }
    const message = lessonLabel() + input.value.trim();
    button.disabled = kind.disabled = study.disabled = input.disabled = true;
    note.textContent = t('正在提交…','Sending…');
    try {
      const result = await getJSON(url, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ receipt, topic:kind.value, message })
      });
      if (result.ok !== true) throw Error('unavailable');
      form.hidden = true;
      input.value = '';
      updateCount();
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
    } finally {
      button.disabled = kind.disabled = study.disabled = input.disabled = false;
      if (!form.hidden) input.focus();
    }
  });
  $('[data-again]').addEventListener('click', () => {
    $('[data-sent]').hidden = true;
    form.hidden = false;
    input.focus();
  });
})();
