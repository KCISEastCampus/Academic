const tocControllers = new WeakMap();
const progressVisibility = new WeakMap();
// A zoomed heading can land below the usual reading line after scrollIntoView.
function readingOffset(heading) {
  const margin = heading && window.getComputedStyle?.(heading).scrollMarginTop;
  return Math.max(140, Math.ceil(parseFloat(margin) || 0) + 1);
}

// A resource can be indexed while closed. Help is only opened by the reader.
function isOutlineTarget(target) {
  if (target.closest?.('[hidden], .lesson-check details, details.hint, details.answer, details.solution')) return false;
  for (let panel = target.closest?.("details"); panel; panel = panel.parentElement?.closest("details")) {
    const label = panel.querySelector(":scope > summary")?.textContent || "";
    if (/\b(?:hints?|answers?|solutions?|feedback|mark scheme)\b|提示|答案|解答|解析|解题思路|评分标准/i.test(label)) return false;
  }
  return true;
}

function openOutlineDetails(target) {
  const panels = [];
  for (let panel = target.closest?.("details:not([open])"); panel; panel = panel.parentElement?.closest("details:not([open])")) {
    panels.push(panel);
  }
  for (const panel of panels.reverse()) panel.open = true;
}

function fragmentTarget() {
  let id = window.location.hash.slice(1);
  try { id = decodeURIComponent(id); } catch { /* Keep literal percent signs. */ }
  return id ? document.getElementById(id) : null;
}

// A short final section cannot reach the reading line. Prefer its explicit
// fragment only while the page is at the bottom and that section is visible.
function clampedFragment(headings, offset) {
  if (!window.location.hash || window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 1) return null;
  const target = fragmentTarget();
  if (!target || !headings.includes(target)) return null;
  const top = target.getBoundingClientRect().top;
  return top > offset && top < window.innerHeight ? target : null;
}

// Only sample the reading position when the reader switches language.
// A question link takes priority over the coarser outline section.
function readingSectionIds() {
  const content = document.getElementById("content-container");
  if (!content) return null;
  const explicit = fragmentTarget();
  if (window.location.hash && (!explicit || !content.contains(explicit))) return null;
  const headings = Array.from(content.querySelectorAll("h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]"))
    .filter(h => !h.id.startsWith("toc-heading-") && !h.closest("details:not([open])") &&
      isOutlineTarget(h) && h.getClientRects().length);
  const question = explicit && (explicit.closest(".lesson-check") ||
    /^(?:q(?:uestion)?-?\d|question-|task-|check-)/i.test(explicit.id));
  if (explicit && !explicit.matches("h1,h2,h3,h4,h5,h6")) return null;
  const offset = readingOffset(headings[0]);
  const preferred = question ? explicit : clampedFragment(headings, offset);
  const current = preferred || findActiveHeading(headings, offset);
  if (!current || (!preferred && current.getBoundingClientRect().top > offset)) return [];

  const ids = [current.id];
  let level = Number(current.tagName[1]);
  for (let i = headings.indexOf(current) - 1; i >= 0 && level > 1; i--) {
    const parentLevel = Number(headings[i].tagName[1]);
    if (parentLevel < level) {
      ids.push(headings[i].id);
      level = parentLevel;
    }
  }
  return ids;
}

function generateTOC() {
  const contentContainer = document.getElementById("content-container");
  const tocContent = document.querySelector(".toc-content");

  if (!contentContainer || !tocContent) return;

  tocControllers.get(contentContainer)?.abort();
  const controller = new AbortController();
  tocControllers.set(contentContainer, controller);
  const signal = controller.signal;
  const focusedControl = tocContent.contains(document.activeElement) ? document.activeElement : null;
  const focusedHref = focusedControl?.closest("li.toc-item")?.querySelector("a[data-toc-link]")?.getAttribute("href");

  initTOCToggle(signal);
  initReadingProgress(signal);

  const headings = Array.from(contentContainer.querySelectorAll(contentContainer.dataset.tocHeadings || "h1, h2, h3, h4"))
    .filter(isOutlineTarget);
  if (headings.length === 0) {
    tocContent.innerHTML = "";
    return;
  }

  const tree = buildTOCTree(headings);
  tocContent.innerHTML = renderTOCTree(tree, window.innerWidth <= 1024 || contentContainer.dataset.tocCompact === "true");

  const tocLinks = Array.from(tocContent.querySelectorAll("a[data-toc-link]"));
  if (focusedHref) {
    const link = tocLinks.find((link) => link.getAttribute("href") === focusedHref);
    const control = focusedControl.classList.contains("toc-collapse")
      ? link?.parentElement.querySelector(".toc-collapse") : link;
    control?.focus({ preventScroll: true });
  }

  // Cache links to avoid O(N) DOM querying on scroll events
  const tocLinkMap = new Map();
  tocLinks.forEach((link) => {
    const href = link.getAttribute("href");
    if (href) {
      tocLinkMap.set(href.slice(1), link);
    }
  });

  let scrollTimer;
  let focusedJump;
  let currentActiveId = null;
  let syncPending = false;
  // Closed descendants may still report rectangles. Keep them out of the
  // ordered list used by the scroll spy, without rescanning on every scroll.
  const visibleHeadings = () => headings.filter(h => !h.closest?.("details:not([open])"));
  let readable = visibleHeadings();

  renderLessonJumps(contentContainer, headings);
  tocContent.addEventListener("click", navigateOutline, { signal });
  document.querySelector(".toc-jumps")?.addEventListener("click", navigateOutline, { signal });

  function navigateOutline(event) {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const collapseBtn = event.target.closest(".toc-collapse");
    if (collapseBtn) {
      event.preventDefault();
      toggleBranch(collapseBtn.closest("li.toc-item"));
      return;
    }

    const link = event.target.closest("a[data-toc-link], a[data-toc-jump]");
    const jump = link?.getAttribute("data-toc-jump");
    if (!link || link.hasAttribute('download') ||
        (link.target && link.target.toLowerCase() !== '_self')) return;

    const targetId = link.getAttribute("href").slice(1);
    const targetElement = document.getElementById(targetId);
    if (!targetElement) return;
    event.preventDefault();

    if (jump && document.getElementById("tocSearch")?.value) document.getElementById("tocSearchClear")?.click();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    focusDestination(targetElement, reducedMotion ? "instant" : "smooth");
    history.replaceState(history.state, "", `#${targetId}`);
    const activeLink = jump ? tocLinkMap.get(jump) : link;
    if (activeLink) setActiveLink(activeLink, false);
  }

  function focusDestination(target, behavior) {
    if (window.innerWidth <= 1024) toggleTOC(false);
    openOutlineDetails(target);
    if (scrollTimer) clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      scrollTimer = null;
      if (signal.aborted) return;
      // Scrolling back can leave the target visible below the reading line.
      // Recheck even then. clampedFragment handles the end of the article.
      const top = target.getBoundingClientRect().top;
      if (top < 0 || top > readingOffset(target)) syncPosition();
    }, 700);
    target.scrollIntoView({ behavior, block: "start" });
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
    focusedJump = { target, width: window.innerWidth, y: window.scrollY };
  }

  function restoreFragment() {
    const target = fragmentTarget();
    if (target && contentContainer.contains(target) && target.closest("details") && isOutlineTarget(target)) {
      focusDestination(target, "instant");
      readable = visibleHeadings();
    }
    const active = tocLinkMap.get(target?.id) || tocLinkMap.get(findActiveHeading(readable)?.id);
    if (active) setActiveLink(active, !!target);
  }

  // Keep the final scroll after fonts and equations settle at a deep link.
  function syncPosition() {
    if (scrollTimer || syncPending) return;
    syncPending = true;
    window.requestAnimationFrame(() => {
      syncPending = false;
      if (signal.aborted || scrollTimer) return;
      const offset = readingOffset(readable[0]);
      const activeHeading = clampedFragment(readable, offset) || findActiveHeading(readable, offset);
      setActiveLink(tocLinkMap.get(activeHeading?.id), true);
    });
  }
  window.addEventListener("scroll", () => {
    // Fonts and diagrams may move the document while the same heading
    // stays at the reading line. Track the adjusted position in that case.
    if (focusedJump && focusedJump.width === window.innerWidth) {
      const { target } = focusedJump;
      const top = target.getBoundingClientRect().top;
      if (top >= 0 && top <= readingOffset(target)) focusedJump.y = window.scrollY;
      else if (!scrollTimer) focusedJump = null;
    }
    syncPosition();
  }, { passive: true, signal });
  window.addEventListener("resize", () => {
    // Reflow above an open resource can move a focused fragment several
    // screens away. Preserve that jump only until the reader moves on.
    if (focusedJump && focusedJump.width !== window.innerWidth) {
      const { target, y } = focusedJump;
      if (document.activeElement === target && currentActiveId === target.id &&
          Math.abs(window.scrollY - y) <= 1 && !target.closest("details:not([open])") &&
          target.getClientRects().length) {
        target.scrollIntoView({ behavior: "instant", block: "start" });
        focusedJump = { target, width: window.innerWidth, y: window.scrollY };
      } else {
        focusedJump = null;
      }
    }
    syncPosition();
  }, { passive: true, signal });
  contentContainer.addEventListener?.("toggle", event => {
    if (event.target.tagName !== "DETAILS") return;
    readable = visibleHeadings();
    // A disclosure can be closed before a jump's scroll guard expires.
    // Its hidden headings can still report in-viewport rectangles.
    if (scrollTimer && !event.target.open && event.target.contains(document.getElementById(currentActiveId))) {
      clearTimeout(scrollTimer);
      scrollTimer = null;
    }
    syncPosition();
  }, { capture: true, signal });
  window.addEventListener("hashchange", restoreFragment, { signal });
  restoreFragment();

  initTOCSearch(tocLinks, signal);

  function setActiveLink(link, autoScrollInToc) {
    const nextActiveId = link?.getAttribute("href").slice(1) || null;
    if (nextActiveId === currentActiveId) {
      return;
    }

    currentActiveId = nextActiveId;
    tocLinks.forEach((item) => {
      item.classList.remove("active");
      item.removeAttribute("aria-current");
    });
    if (!link) return;
    link.classList.add("active");
    link.setAttribute("aria-current", "location");
    expandAncestors(link.closest("li.toc-item"));

    if (autoScrollInToc && window.innerWidth > 1024) {
      syncLinkVisibility(link);
    }
  }

  function syncLinkVisibility(link) {
    // A short drawer scrolls as a whole. Never scroll the article to reveal
    // the active outline entry.
    const pane = tocContent.scrollHeight > tocContent.clientHeight ? tocContent :
      tocContent.closest?.("#toc") || tocContent;
    const containerRect = pane.getBoundingClientRect();
    const linkRect = link.getBoundingClientRect();
    const topPadding = 18;
    const bottomPadding = 22;

    const isAbove = linkRect.top < containerRect.top + topPadding;
    const isBelow = linkRect.bottom > containerRect.bottom - bottomPadding;

    if (!isAbove && !isBelow) {
      return;
    }

    const delta = linkRect.top - containerRect.top - containerRect.height * 0.35;
    pane.scrollTo({
      top: pane.scrollTop + delta,
      behavior: "auto"
    });
  }
}

// A compact outline may omit a task heading (for example AS Maths uses h2).
// Jump to the actual task while highlighting its enclosing outline section.
function renderLessonJumps(content, outline) {
  const shortcuts = document.querySelector(".toc-jumps");
  if (!shortcuts) return;

  const cn = document.documentElement.lang === "zh-CN";
  const headings = Array.from(content.querySelectorAll("h2[id], h3[id], h4[id]"))
    .filter(h => !h.closest("details, [hidden]"));
  // Prefer a dedicated exercise section to the first check within a lesson.
  const practice = /^(practice|independent-practice|independent|independent-design|mixed-tasks|mixed-a|l\d+-independent(?:-start)?)$/;
  const check = /^(?!(entry|after|later|retry|review)-)(check-[\w-]+|[\w-]+-(check|task))$/;
  const destinations = [
    [practice, "Practice", "练习", check],
    [/^((diagnose-and-|repair-and-)?retry|retry-[\w-]+|l\d+-retry)$/, "Retry", "重试"],
    [/^quick-reference$/, "Reference", "速查"],
    [/^(later-review|later-check|l\d+-later(?:-task)?)$/, "Review", "回顾"]
  ];
  shortcuts.replaceChildren();
  for (const [match, en, zh, fallback] of destinations) {
    const heading = headings.find(h => match.test(h.id)) || (fallback && headings.find(h => fallback.test(h.id)));
    if (!heading) continue;
    const link = document.createElement("a");
    link.href = "#" + heading.id;
    const section = outline.findLast(h => h === heading ||
      (h.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING));
    link.dataset.tocJump = section?.id || heading.id;
    link.textContent = cn ? zh : en;
    link.title = heading.textContent.trim();
    shortcuts.append(link);
    if (shortcuts.childElementCount === 3) break;
  }
  shortcuts.hidden = !shortcuts.childElementCount;
}

function buildTOCTree(headings) {
  const roots = [];
  const stack = [];

  headings.forEach((heading, index) => {
    const id = heading.id || `toc-heading-${index}`;
    heading.id = id;

    const level = Number(heading.tagName.substring(1));
    const node = {
      id,
      text: heading.textContent.trim(),
      shortTitle: heading.dataset?.tocTitle,
      level,
      children: []
    };

    while (stack.length && level <= stack[stack.length - 1].level) {
      stack.pop();
    }

    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }

    stack.push(node);
  });

  return roots;
}

function renderTOCTree(nodes, compact = false) {
  let branchIndex = 0;
  const renderNodes = (list) => {
    let html = '<ul class="toc-tree">';
    list.forEach((node) => {
      const levelClass = `toc-h${node.level}`;
      const hasChildren = node.children.length > 0;
      const branchId = hasChildren ? `toc-branch-${branchIndex++}` : "";
      const itemClass = hasChildren ? `toc-item has-children ${compact ? "collapsed" : "expanded"}` : "toc-item";

      html += `<li class="${itemClass} ${levelClass} toc-level-${node.level}">`;
      html += '<div class="toc-row">';

      if (hasChildren) {
        html += `<button class="toc-collapse" type="button" aria-labelledby="${branchId}-action ${branchId}-title" aria-expanded="${!compact}" aria-controls="${branchId}"><span id="${branchId}-action" class="visually-hidden" data-ui="collapse_section">${document.documentElement.lang === 'zh-CN' ? '展开或收起本节' : 'Collapse or expand section'}</span></button>`;
      } else {
        html += '<span class="toc-spacer" aria-hidden="true"></span>';
      }

      const fullName = node.shortTitle
        ? ` aria-label="${escapeHtml(node.shortTitle)} · ${escapeHtml(node.text)}" title="${escapeHtml(node.text)}"` : "";
      html += `<a${hasChildren ? ` id="${branchId}-title"` : ''} data-toc-link href="#${escapeHtml(node.id)}"${fullName}>${escapeHtml(node.shortTitle || node.text)}</a>`;
      html += "</div>";

      if (hasChildren) {
        html += `<div id="${branchId}" class="toc-children">${renderNodes(node.children)}</div>`;
      }

      html += "</li>";
    });
    html += "</ul>";
    return html;
  };

  return renderNodes(nodes);
}

function findActiveHeading(headings, offset = readingOffset(headings[0])) {
  if (headings.length === 0) return null;
  // Headings can sit inside positioned reading and example containers.
  if (headings[0].getBoundingClientRect().top > offset) return headings[0];

  let low = 0;
  let high = headings.length - 1;
  let activeIndex = 0;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (headings[mid].getBoundingClientRect().top <= offset) {
      activeIndex = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return headings[activeIndex];
}

function expandAncestors(item) {
  let current = item;
  while (current) {
    if (current.classList.contains("collapsed")) {
      current.classList.remove("collapsed");
      current.classList.add("expanded");
      const button = current.querySelector(":scope > .toc-row > .toc-collapse");
      if (button) button.setAttribute("aria-expanded", "true");
    }
    current = current.parentElement ? current.parentElement.closest("li.toc-item") : null;
  }
}

function toggleBranch(item) {
  if (!item || !item.classList.contains("has-children")) return;
  const isCollapsed = item.classList.toggle("collapsed");
  item.classList.toggle("expanded", !isCollapsed);

  const button = item.querySelector(":scope > .toc-row > .toc-collapse");
  if (button) {
    button.setAttribute("aria-expanded", String(!isCollapsed));
  }
}

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function initTOCToggle(signal) {
  const tocToggle = document.getElementById("tocToggle");
  const toc = document.getElementById("toc");

  if (!tocToggle || !toc) return;

  tocToggle.setAttribute("aria-controls", "toc");
  const syncVisibility = () => toggleTOC(window.innerWidth <= 1024 && toc.classList.contains("show"), false);
  syncVisibility();
  window.addEventListener("resize", syncVisibility, { passive: true, signal });

  tocToggle.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    toggleTOC(!toc.classList.contains("show"));
  }, { signal });

  document.addEventListener("click", (event) => {
    if (
      window.innerWidth <= 1024 &&
      toc.classList.contains("show") &&
      !toc.contains(event.target) &&
      !tocToggle.contains(event.target)
    ) {
      toggleTOC(false);
    }
  }, { signal });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.defaultPrevented && !event.isComposing &&
        event.keyCode !== 229 && toc.classList.contains("show")) {
      event.preventDefault();
      toggleTOC(false);
      tocToggle.focus({ preventScroll: true });
    }
  }, { signal });

  // Let Tab leave the non-modal drawer without leaving the page scroll-locked.
  document.addEventListener("focusin", (event) => {
    if (window.innerWidth <= 1024 && toc.classList.contains("show") &&
        !toc.contains(event.target) && !tocToggle.contains(event.target)) {
      toggleTOC(false, false);
    }
  }, { signal });
}

function toggleTOC(show, focusOnOpen = true) {
  const toc = document.getElementById("toc");
  const tocToggle = document.getElementById("tocToggle");

  if (!toc || !tocToggle) return;

  const mobile = window.innerWidth <= 1024;
  show = mobile && show;
  const wasOpen = toc.classList.contains("show");
  const focusInTOC = toc.contains(document.activeElement);
  const visible = !mobile || show;
  const toggleIcon = tocToggle.querySelector("i");
  if (toggleIcon) toggleIcon.className = show ? "bi bi-x" : "bi bi-journal-text";
  const wasVisible = !toc.inert;
  toc.inert = !visible;
  toc.setAttribute("aria-hidden", String(!visible));
  if (visible !== wasVisible) progressVisibility.get(toc)?.();
  tocToggle.setAttribute("aria-expanded", String(visible));
  document.querySelectorAll(".subject-header, #content-container, footer, .back-to-top").forEach(element => {
    element.inert = mobile && show;
  });

  if (show) {
    toc.classList.add("show");
    tocToggle.classList.add("active");
    if (mobile) {
      document.getElementById("siteNavLinks")?.classList.remove("show");
      document.getElementById("siteNavToggle")?.setAttribute("aria-expanded", "false");
      document.body.style.overflow = "hidden";
      document.body.classList.add("toc-open");
      if (focusOnOpen && !wasOpen) {
        const links = Array.from(toc.querySelectorAll("a[data-toc-link]"));
        const visibleLink = link => link.getClientRects().length > 0;
        const current = links.find(link => link.getAttribute("aria-current") === "location" && visibleLink(link));
        const target = current || links.find(visibleLink) || document.getElementById("tocSearch") || tocToggle;
        target.focus({ preventScroll: true });
        target.scrollIntoView?.({ block: "nearest", behavior: "instant" });
      }
    }
  } else {
    toc.classList.remove("show");
    tocToggle.classList.remove("active");
    if (wasOpen) document.body.style.overflow = "";
    document.body.classList.remove("toc-open");
    if (mobile && focusInTOC) tocToggle.focus({ preventScroll: true });
    if (!mobile && document.activeElement === tocToggle) {
      document.getElementById("tocSearch")?.focus({ preventScroll: true });
    }
  }
}

function initTOCSearch(tocLinks, signal) {
  const searchInput = document.getElementById("tocSearch");
  const searchClear = document.getElementById("tocSearchClear");
  const status = document.getElementById("tocFilterStatus");
  const actions = document.getElementById("tocFilterActions");

  if (!searchInput || !searchClear) return;

  // Pre-compute and cache search data to avoid O(N) DOM queries on every keystroke
  const cachedLinks = tocLinks.map((link) => {
    const href = link.getAttribute("href");
    const targetId = href ? href.slice(1) : "";
    const targetElement = targetId ? document.getElementById(targetId) : null;
    const originalText = targetElement ? targetElement.textContent.trim() : link.textContent.trim();
    return {
      link: link,
      item: link.closest(".toc-item"),
      originalText,
      label: targetElement?.dataset?.tocTitle || originalText,
      lowerText: originalText.toLowerCase()
    };
  });

  function updateFilter() {
    const searchTerm = searchInput.value.toLowerCase().trim();
    searchClear.style.display = searchTerm ? "flex" : "none";

    let visibleCount = 0;
    const matchedItems = [];

    // Pre-compile the regex once per keystroke, rather than inside the O(N) loop
    let searchPattern = null;
    if (searchTerm) {
      searchPattern = new RegExp(`(${searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
    }

    cachedLinks.forEach((cacheItem) => {
      const { link, item, label, lowerText } = cacheItem;
      // Keep the concise label until the filter matches only the full heading.
      const labelMatches = label.toLowerCase().includes(searchTerm);
      const originalText = labelMatches ? label : cacheItem.originalText;
      link.textContent = originalText;

      const matches = labelMatches || lowerText.includes(searchTerm);

      if (matches || !searchTerm) {
        if (item) item.style.display = "";
        visibleCount += 1;
        if (matches && searchTerm && item) {
          matchedItems.push(item);
        }
        if (searchTerm && searchPattern) {
          const parts = [];
          let start = 0;
          for (const match of originalText.matchAll(searchPattern)) {
            const mark = document.createElement('mark');
            mark.className = 'toc-match';
            mark.textContent = match[0];
            parts.push(originalText.slice(start, match.index), mark);
            start = match.index + match[0].length;
          }
          link.replaceChildren(...parts, originalText.slice(start));
        }
      } else {
        if (item) item.style.display = "none";
      }
    });

    if (searchTerm) {
      matchedItems.forEach((item) => {
        expandAncestors(item);
        let ancestor = item.parentElement?.closest("li.toc-item");
        while (ancestor) {
          ancestor.style.display = "";
          ancestor = ancestor.parentElement?.closest("li.toc-item");
        }
      });
    }

    if (status) {
      const keys = visibleCount === 0 ? ['toc_no_headings', 'empty']
        : visibleCount === 1 ? ['toc_one_heading', 'single'] : ['toc_heading_count', 'count'];
      const message = window.siteLanguage?.text(keys[0]) || status.dataset[keys[1]];
      const next = searchTerm ? message.replace('%count%', visibleCount) : '';
      if (status.textContent !== next) status.textContent = next;
    }
    if (actions) actions.hidden = !searchTerm || visibleCount !== 0;
    if (document.activeElement === searchInput && searchInput.closest("#toc.show")) {
      searchInput.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }

  searchInput.addEventListener("input", updateFilter, { signal });
  document.getElementById("siteLanguage")?.addEventListener("change", () => {
    if (searchInput.value) updateFilter();
  }, { signal });
  if (searchInput.value) updateFilter();

  searchClear.addEventListener("click", () => {
    searchInput.value = "";
    searchInput.dispatchEvent(new Event("input"));
    searchInput.focus();
  }, { signal });

  searchInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.isComposing && event.keyCode !== 229 && searchInput.value) {
      event.preventDefault();
      event.stopPropagation();
      searchInput.value = "";
      searchInput.dispatchEvent(new Event("input"));
    }
  }, { signal });

}

function initReadingProgress(signal) {
  const progressBar = document.getElementById("readingProgress");
  const progressText = document.getElementById("progressText");
  const contentContainer = document.getElementById("content-container");

  if (!progressBar || !progressText || !contentContainer) return;

  const toc = document.getElementById("toc");
  const track = progressBar.parentElement;
  if (track) {
    track.setAttribute("role", "progressbar");
    const label = () => track.setAttribute("aria-label", toc?.lang === "zh-CN" ? "阅读进度" : "Reading progress");
    label();
    document.getElementById("siteLanguage")?.addEventListener("change", label, { signal });
  }

  let cachedWindowHeight = 0;
  let cachedContentTop = 0;
  let cachedContentHeight = 0;

  function updateDimensions() {
    if (toc?.inert) return;
    cachedWindowHeight = window.innerHeight;
    cachedContentTop = contentContainer.getBoundingClientRect().top + window.pageYOffset;
    cachedContentHeight = contentContainer.offsetHeight;
    updateProgress(); // Ensure progress is correct after resize
  }

  // Update dimensions on resize
  window.addEventListener("resize", updateDimensions, { passive: true, signal });

  // Update dimensions if content changes (e.g. lazy loaded images)
  if (window.ResizeObserver) {
    const resizeObserver = new ResizeObserver(updateDimensions);
    resizeObserver.observe(contentContainer);
    // Content can move when the header changes without changing its own size.
    resizeObserver.observe(document.body);
    signal?.addEventListener("abort", () => resizeObserver.disconnect(), { once: true });
  }

  function updateProgress() {
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
    const contentBottom = cachedContentTop + cachedContentHeight;

    let progress = 0;
    if (scrollTop < cachedContentTop) {
      progress = 0;
    } else if (scrollTop + cachedWindowHeight > contentBottom) {
      progress = 100;
    } else {
      const scrolled = scrollTop - cachedContentTop;
      const scrollable = Math.max(1, cachedContentHeight - cachedWindowHeight);
      progress = (scrolled / scrollable) * 100;
    }

    progress = Math.max(0, Math.min(100, progress));
    progressBar.style.width = `${progress}%`;
    const percent = Math.round(progress);
    if (progressText.textContent !== `${percent}%` || !track?.hasAttribute("aria-valuenow")) {
      progressText.textContent = `${percent}%`;
      track?.setAttribute("aria-valuenow", String(percent));
    }
  }

  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(() => {
      ticking = false;
      if (signal?.aborted || toc?.inert) return;
      if (window.ResizeObserver) updateProgress();
      else updateDimensions();
    });
  }

  function syncVisibility() {
    if (toc?.inert) {
      window.removeEventListener("scroll", onScroll);
      return;
    }
    window.addEventListener("scroll", onScroll, { passive: true, signal });
    updateDimensions();
  }
  if (toc) {
    progressVisibility.set(toc, syncVisibility);
    signal?.addEventListener("abort", () => progressVisibility.delete(toc), { once: true });
  }
  syncVisibility();
}

