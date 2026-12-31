function initImageModal() {
  if (document.getElementById('imageModalOverlay')) return;
  const chinese = document.documentElement.lang === 'zh-CN';
  document.body.insertAdjacentHTML('beforeend', `
    <dialog id="imageModalOverlay" class="image-modal-overlay" aria-label="${chinese ? '图片放大' : 'Enlarged image'}">
      <button id="imageModalClose" class="image-modal-close" type="button" autofocus aria-label="${chinese ? '关闭图片' : 'Close image'}">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M18 6L6 18M6 6L18 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        </svg>
      </button>
      <button id="imageModalZoom" class="image-modal-zoom" type="button" aria-pressed="false">${chinese ? '放大 4 倍' : 'Zoom 4×'}</button>
      <div class="image-modal-content" tabindex="0" role="region" aria-label="${chinese ? '图片，可滚动查看细节' : 'Image; scroll to view details'}"><img id="imageModalImg" alt=""></div>
    </dialog>
  `);
  const overlay = document.getElementById('imageModalOverlay');
  const modalImg = document.getElementById('imageModalImg');
  const closeBtn = document.getElementById('imageModalClose');
  const zoomBtn = document.getElementById('imageModalZoom');
  let zoomed = false;
  let opener;
  let previousOverflow;

  function addZoomButton(img) {
    // Keep existing image links and picture/source relationships intact.
    if (img.closest('a, button')) return;
    const target = img.closest('picture') || img;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'image-zoom-trigger';
    button.setAttribute('aria-label', (chinese ? '放大图片：' : 'Enlarge image: ') + (img.alt || (chinese ? '图示' : 'Diagram')));
    button.setAttribute('aria-haspopup', 'dialog');
    target.before(button);
    button.appendChild(target);
    button.addEventListener('click', () => {
      if (overlay.open) return;
      // Escape restores native focus before the queued close event. A quick
      // Enter can already be opening another image under the same scroll lock.
      if (opener) resetZoom();
      else previousOverflow = document.body.style.overflow;
      opener = button;
      zoomBtn.disabled = true;
      modalImg.src = img.dataset.lazyPending === 'true' ? img.dataset.src : (img.currentSrc || img.src);
      modalImg.alt = img.alt;
      overlay.classList.add('active');
      overlay.showModal();
      document.body.style.overflow = 'hidden';
      closeBtn.focus();
    });
  }

  const content = document.getElementById('content-container');
  content?.querySelectorAll('img').forEach(addZoomButton);

  // TMUA replaces the problem body each time a question opens. Observe just
  // that replacement, without scanning the lesson on every MathJax update.
  const panelBody = document.getElementById('panel-body');
  if (panelBody && content?.contains(panelBody)) {
    new MutationObserver(() => panelBody.querySelectorAll('img').forEach(addZoomButton))
      .observe(panelBody, { childList: true });
  }

  modalImg.addEventListener('load', () => { zoomBtn.disabled = false; });
  closeBtn.addEventListener('click', () => overlay.close());
  zoomBtn.addEventListener('click', () => {
    // object-fit: contain can leave wide empty margins around a portrait.
    // Scale the visible image, excluding those margins.
    const box = modalImg.getBoundingClientRect();
    const width = modalImg.naturalHeight
      ? Math.min(box.width, box.height * modalImg.naturalWidth / modalImg.naturalHeight)
      : box.width;
    if (!width) return;
    zoomed = !zoomed;
    modalImg.style.width = zoomed ? `${width * 4}px` : '';
    overlay.classList.toggle('is-zoomed', zoomed);
    zoomBtn.setAttribute('aria-pressed', String(zoomed));
    zoomBtn.textContent = zoomed ? (chinese ? '适合屏幕' : 'Fit to screen') : (chinese ? '放大 4 倍' : 'Zoom 4×');
  });
  overlay.addEventListener('click', event => {
    if (event.target === overlay) overlay.close();
  });
  function resetZoom() {
    overlay.classList.remove('is-zoomed');
    zoomed = false;
    zoomBtn.setAttribute('aria-pressed', 'false');
    zoomBtn.textContent = chinese ? '放大 4 倍' : 'Zoom 4×';
    modalImg.style.width = '';
  }

  // Ignore a previous opening's delayed close event after a rapid reopen.
  overlay.addEventListener('close', () => {
    if (overlay.open || !opener) return;
    overlay.classList.remove('active');
    resetZoom();
    modalImg.removeAttribute('src');
    document.body.style.overflow = previousOverflow;
    const trigger = opener;
    opener = null;
    if (trigger.isConnected) trigger.focus();
  });
}

document.addEventListener('DOMContentLoaded', initImageModal);
