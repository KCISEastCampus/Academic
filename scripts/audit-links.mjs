#!/usr/bin/env node
// Static audit of the generated site: reports broken internal links plus a
// summary of basic page semantics (title / h1 / lang / description / img alt).
// Exits non-zero when broken internal links are found so CI can fail on them;
// h1 / lang enforcement lives in scripts/test-semantic-html.js.
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const siteArg = process.argv.find(arg => arg.startsWith('--site-dir='));
const positional = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '';
const site = path.resolve(scriptDir, '..', siteArg ? siteArg.slice('--site-dir='.length) : (positional || '_site'));

const htmlFiles = [];
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if (entry.isFile() && entry.name.endsWith('.html')) htmlFiles.push(full);
  }
}
await walk(site);

function existsAsFile(p) {
  return stat(p).then(s => s.isFile()).catch(() => false);
}

const issues = [];
const pages = [];
for (const file of htmlFiles) {
  const rel = '/' + path.relative(site, file).replaceAll('\\', '/');
  const html = await readFile(file, 'utf8');
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() || '';
  const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)]
    .map(m => m[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const lang = html.match(/<html\b[^>]*\blang=["']([^"']+)["']/i)?.[1] || '';
  const desc = html.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)/i)?.[1]
    || html.match(/<meta\b[^>]*content=["']([^"']*)["'][^>]*name=["']description["']/i)?.[1] || '';
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map(m => m[0]);
  const missingAlt = imgs.filter(tag => !/\balt\s*=/.test(tag));
  const emptyAlt = imgs.filter(tag => /\balt\s*=\s*["']\s*["']/.test(tag));
  const links = [...html.matchAll(/\b(?:href|src)\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]);
  const localLinks = links.filter(href => !/^(?:[a-z]+:|\/\/|#|data:|javascript:|mailto:|tel:)/i.test(href));
  const broken = [];
  for (const href of localLinks) {
    let pathname = href.split(/[?#]/)[0];
    if (!pathname) continue;
    try { pathname = decodeURIComponent(pathname); } catch {}
    const target = pathname.startsWith('/')
      ? path.join(site, pathname.replace(/^\//, ''))
      : path.resolve(path.dirname(file), pathname);
    let ok = await existsAsFile(target);
    if (!ok && !path.extname(target)) ok = await existsAsFile(target + '.html');
    if (!ok) ok = await existsAsFile(path.join(target, 'index.html'));
    if (!ok) broken.push(href);
  }
  pages.push({ rel, title: title.length, h1: h1s.length, lang, desc: desc.length, imgs: imgs.length, missingAlt: missingAlt.length, emptyAlt: emptyAlt.length, broken: broken.length, missingAltSamples: missingAlt.slice(0, 3) });
  if (broken.length) issues.push({ rel, broken: [...new Set(broken)].slice(0, 15) });
}

const summary = {
  siteDir: site,
  pages: htmlFiles.length,
  missingTitle: pages.filter(p => !p.title).length,
  missingH1: pages.filter(p => !p.h1).length,
  missingLang: pages.filter(p => !p.lang).length,
  missingDescription: pages.filter(p => !p.desc).length,
  pagesWithBrokenLinks: issues.length,
  brokenLinkInstances: issues.reduce((n, x) => n + x.broken.length, 0),
  imagesMissingAlt: pages.reduce((n, p) => n + p.missingAlt, 0),
  imagesEmptyAlt: pages.reduce((n, p) => n + p.emptyAlt, 0),
};
console.log(JSON.stringify({
  summary,
  pagesMissingH1: pages.filter(p => !p.h1).map(p => p.rel),
  pagesMissingLang: pages.filter(p => !p.lang).map(p => p.rel),
  pagesMissingDescription: pages.filter(p => !p.desc).map(p => p.rel),
  pagesWithMissingAlt: pages.filter(p => p.missingAlt).map(p => ({ rel: p.rel, count: p.missingAlt, samples: p.missingAltSamples })),
  issues: issues.slice(0, 30),
}, null, 2));

if (issues.length) {
  console.error(`audit-links: ${summary.brokenLinkInstances} broken internal link(s) on ${summary.pagesWithBrokenLinks} page(s)`);
  process.exit(1);
}
