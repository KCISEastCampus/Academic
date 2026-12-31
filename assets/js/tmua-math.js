let notesMathQueue = Promise.resolve();
let notesMathObserver;
const pendingNotesMath = new Set();
let notesMathScheduled = false;
function fitNotesMath(wrapper) {
  const formula = wrapper.querySelector('mjx-container, math');
  wrapper.classList.toggle('notes-math-overflow', Boolean(formula && (formula.getBoundingClientRect().width > wrapper.clientWidth || wrapper.scrollWidth > wrapper.clientWidth + 2)));
}
function fitNotesMathRoot(root) {
  if (root.matches('.notes-inline-math')) fitNotesMath(root);
  else root.querySelectorAll('.notes-inline-math').forEach(fitNotesMath);
}
const notesMathResizeObserver = typeof ResizeObserver === 'function'
  ? new ResizeObserver(entries => entries.forEach(entry => fitNotesMathRoot(entry.target))) : null;
function watchNotesMath(root) {
  fitNotesMathRoot(root);
  notesMathResizeObserver?.observe(root);
}

function scheduleNotesMath() {
  if (notesMathScheduled || !pendingNotesMath.size) return;
  notesMathScheduled = true;
  requestAnimationFrame(() => {
    const batch = [...pendingNotesMath].slice(0, 12);
    batch.forEach(root => pendingNotesMath.delete(root));
    notesMathQueue = notesMathQueue.then(async () => {
      const visible = batch.filter(root => root.getClientRects().length);
      if (visible.length) {
        await MathJax.typesetPromise(visible);
        visible.forEach(root => {
          notesMathObserver.unobserve(root);
          watchNotesMath(root);
        });
      }
    }).catch(error => console.error('Notes MathJax rendering failed', error)).finally(() => {
      notesMathScheduled = false;
      scheduleNotesMath();
    });
  });
}
function renderNotesMath(update) {
  if (!window.MathJax?.typesetPromise) {
    if (update) {
      update();
      document.querySelectorAll('#panel.open #panel-body').forEach(watchNotesMath);
    }
    return notesMathQueue;
  }
  if (update) {
    notesMathQueue = notesMathQueue.then(async () => {
      update();
      const roots = [...document.querySelectorAll('#panel.open #panel-body')];
      await MathJax.typesetPromise(roots);
      roots.forEach(watchNotesMath);
    }).catch(error => console.error('Notes MathJax rendering failed', error));
    return notesMathQueue;
  }
  if (!notesMathObserver) {
    notesMathObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) pendingNotesMath.add(entry.target);
        else pendingNotesMath.delete(entry.target);
      });
      scheduleNotesMath();
    }, {rootMargin: '300px 0px'});
    document.querySelectorAll('main .notes-inline-math, main .notes-block-math')
      .forEach(root => {
        watchNotesMath(root);
        notesMathObserver.observe(root);
      });
  }
  return notesMathQueue;
}
// Native MathML also needs a local scroll area while MathJax is pending
// or unavailable. Observe hidden versions too so switching modes refits them.
document.addEventListener('DOMContentLoaded', () => {
  if (!window.MathJax?.typesetPromise) {
    document.querySelectorAll('main .notes-inline-math').forEach(watchNotesMath);
  }
}, { once: true });
document.addEventListener('toggle', event => {
  if (event.target.matches('#panel-body details[open]')) fitNotesMathRoot(event.target);
}, true);
document.addEventListener('mathjaxLoaded', () => {
  const start = () => {
    renderNotesMath();
    // A reader may have opened a problem before the engine was ready.
    if (document.querySelector?.('#panel.open math')) renderNotesMath(() => {});
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, {once: true});
  } else {
    start();
  }
});
