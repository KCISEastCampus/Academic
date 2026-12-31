// Shared by the site audit and bilingual checks. Index only actual attributes,
// never example markup in scripts/comments or data-id, aria-labelledby, etc.
const path = require('node:path');
const origin = 'https://academic.kcisec.site';
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };

function unescapeHtml(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (raw, key) => {
    if (key[0] !== '#') return entities[key.toLowerCase()];
    const n = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return n <= 0x10ffff ? String.fromCodePoint(n) : raw;
  });
}

function decode(value) {
  try { return decodeURIComponent(value); } catch { return value; }
}

function indexHtml(html) {
  const anchors = new Set();
  const links = [];
  const images = [];
  const generated = [];
  let contentTag, depth = 0, headingIndex = 0, headings;
  let hasToc = false, hasGenerator = false;
  // Keep src on external scripts, but skip the raw text between their tags.
  const tags = /<!--[\s\S]*?-->|<(\/?)([a-z][\w:-]*)((?:[^<>"']|"[^"]*"|'[^']*')*)>/gi;
  let tag;
  while ((tag = tags.exec(html))) {
    if (!tag[2]) continue;
    const name = tag[2].toLowerCase();
    if (tag[1]) {
      if (depth && name === contentTag) depth--;
      continue;
    }
    const attrs = Object.create(null);
    for (const m of tag[3].matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      const key = m[1].toLowerCase();
      if (/^(?:id|name|class|src|href|alt|width|height|data-toc-headings)$/.test(key)) {
        attrs[key] ??= unescapeHtml(m[2] ?? m[3] ?? m[4] ?? '');
      }
    }
    if (name === 'img') images.push({ alt: attrs.alt, width: attrs.width, height: attrs.height, tag: tag[0] });
    if (attrs.id) anchors.add(attrs.id);
    if (name === 'a' && attrs.name) anchors.add(attrs.name);
    for (const href of [attrs.href, attrs.src]) if (href?.trim()) links.push(href.trim());

    // Mirror toc_generator.js only for real, unnumbered headings in its container.
    if (attrs.id === 'content-container') {
      contentTag = name;
      headings = (attrs['data-toc-headings'] || 'h1,h2,h3,h4').toLowerCase().split(/\s*,\s*/);
    }
    if (name === contentTag && (depth || attrs.id === 'content-container')) depth++;
    if (depth && headings.includes(name)) {
      if (!attrs.id) generated.push('toc-heading-' + headingIndex);
      headingIndex++;
    }
    if (attrs.class?.split(/\s+/).includes('toc-content')) hasToc = true;
    if (name === 'script' && attrs.src?.split(/[?#]/)[0] === '/assets/js/toc_generator.js') hasGenerator = true;
    if (/^(script|style|title|textarea|template)$/.test(name)) {
      const end = new RegExp('</' + name + '\\s*>', 'ig');
      end.lastIndex = tags.lastIndex;
      if (end.exec(html)) tags.lastIndex = end.lastIndex;
    }
  }
  if (hasToc && hasGenerator) for (const id of generated) anchors.add(id);
  return { anchors, links, images };
}

// Paths are site-relative with a leading slash. Callers cache by resolved file
// so /zh/x/, /zh/x/index.html and links with queries share the same ID set.
function checkLink(source, href, exists, anchorsFor) {
  let url;
  try {
    const base = source.replace(/[%#?]/g, encodeURIComponent);
    url = new URL(href, origin + base);
  } catch { return { broken: true }; }
  if (url.origin !== origin || !/^https?:$/.test(url.protocol)) return {};
  const file = path.posix.normalize(decode(url.pathname).replaceAll('\\', '/'));
  const candidates = [file];
  if (!path.posix.extname(file) && !file.endsWith('/')) candidates.push(file + '.html');
  candidates.push(path.posix.join(file, 'index.html'));
  const target = candidates.find(exists);
  // The survey landing page is served separately from Jekyll. This exception
  // covers only its entry URL, never child pages or links with a fragment.
  if (!target && url.pathname === '/academic-forum/' && !url.hash) return {};
  if (!target) return { broken: true };
  // A media/PDF fragment is not an HTML ID. Text fragments may follow an ID.
  const raw = url.hash.slice(1).split(':~:')[0];
  if (!raw || !/\.html?$/i.test(target)) return {};
  const id = decode(raw);
  if (/^top$/i.test(id)) return {};
  const anchors = anchorsFor(target);
  return { broken: !anchors.has(id) && !anchors.has(raw), target, id };
}

module.exports = { indexHtml, checkLink };
