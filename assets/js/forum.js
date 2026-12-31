// The course links and the council card use the same cutoffs, even across an open tab.
(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const feature = $('[data-forum]');
  if (!feature) return;
  const { end, finish, statusUrl } = feature.dataset;
  const deadline = Date.parse(end);
  const endsAt = Date.parse(finish);
  const sessions = Number(feature.dataset.mask);
  const state = $('.sc-state');
  const firstNote = $('[data-first-note]');
  const preferred = Date.parse(firstNote?.dataset.firstNote);
  let sequence = 0;
  let timer;

  function render(mode, mask) {
    feature.dataset.mode = mode;
    if (state) state.textContent = state.dataset[mode];
    for (const node of document.querySelectorAll('[data-forum-show]')) {
      node.hidden = !node.dataset.forumShow.split(' ').includes(mode);
    }
    if (!state) return;
    for (const day of document.querySelectorAll('[data-until]')) {
      const active = Date.now() < Date.parse(day.dataset.until) &&
        (mask === undefined || Boolean(mask & Number(day.dataset.mask)));
      day.querySelector('small').hidden = active;
    }
    const open = mode === 'available';
    $('[data-ask]').hidden = !open;
    $('[data-info]').hidden = !open;
    if (firstNote) firstNote.hidden = !open || !(Date.now() < preferred);
    $('[data-unavailable]').hidden = mode !== 'unknown';
    $('[data-details]').className = open || mode === 'published' ? 'sc-link' : 'sc-button';
  }

  async function refresh() {
    clearTimeout(timer);
    const current = ++sequence;
    if ($('[data-recap]')?.getAttribute('href')?.trim()) return render('published', 0);
    if (!Number.isFinite(deadline) || !(endsAt >= deadline) ||
        !Number.isInteger(sessions) || sessions < 1 || sessions > 15) return render('unknown');

    const now = Date.now();
    if (now >= endsAt) return render('ended', 0);
    if (now >= deadline) {
      timer = setTimeout(refresh, Math.min(endsAt - now, 2147483647));
      return render('closed', 0);
    }
    // A paused or closed survey must also update links on study pages.
    // Once the deadline passes no page requests live availability.
    // Hide the optional early reminder on time, even while a status request is pending.
    if (firstNote && now >= preferred) firstNote.hidden = true;
    const next = preferred > now ? Math.min(preferred, deadline) : deadline;
    timer = setTimeout(refresh, Math.min(next - now, 60000));
    const controller = new AbortController();
    const limit = setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetch(statusUrl, {cache: 'no-store', signal: controller.signal});
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw Error();
      const {open, paused, mask} = await response.json();
      if (current !== sequence) return;
      if (Date.now() >= deadline) return refresh();
      if (typeof open !== 'boolean' || typeof paused !== 'boolean' ||
          !Number.isInteger(mask) || mask < 0 || mask > 15) throw Error();
      if (!(mask & sessions)) return render('closed', mask);
      render(paused ? 'paused' : open ? 'available' : 'unknown', mask);
    } catch {
      if (current === sequence) {
        if (Date.now() >= deadline) return refresh();
        render('unknown');
      }
    } finally { clearTimeout(limit); }
  }
  refresh();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearTimeout(timer); ++sequence; }
    else refresh();
  });
  window.addEventListener('pageshow', e => { if (e.persisted) refresh(); });
})();
