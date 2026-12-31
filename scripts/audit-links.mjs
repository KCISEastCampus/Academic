#!/usr/bin/env node
// Static audit of the generated site: reports broken internal links plus a
// summary of basic page semantics (title / h1 / lang / description / img alt).
// Exits non-zero when broken internal links are found so CI can fail on them;
// h1 / lang enforcement lives in scripts/test-semantic-html.js.
import { readdir, readFile } from 'node:fs/promises';
import fragments from './link-fragments.cjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const siteArg = process.argv.find(arg => arg.startsWith('--site-dir='));
const positional = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '';
const site = path.resolve(scriptDir, '..', siteArg ? siteArg.slice('--site-dir='.length) : (positional || '_site'));

const htmlFiles = [];
const files = new Set();
const relativeUrl = file => '/' + path.relative(site, file).replaceAll('\\', '/');
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') && entry.name !== '.well-known') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if (entry.isFile()) {
      files.add(relativeUrl(full));
      if (/\.html?$/i.test(entry.name)) htmlFiles.push(full);
    }
  }
}
await walk(site);

const index = new Map();
const issues = [];
const pages = [];
for (const file of htmlFiles) {
  const rel = relativeUrl(file);
  const html = await readFile(file, 'utf8');
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() || '';
  const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)]
    .map(m => m[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const lang = html.match(/<html\b[^>]*\blang=["']([^"']+)["']/i)?.[1] || '';
  const desc = html.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)/i)?.[1]
    || html.match(/<meta\b[^>]*content=["']([^"']*)["'][^>]*name=["']description["']/i)?.[1] || '';
  const parsed = fragments.indexHtml(html);
  const imgs = parsed.images;
  const missingAlt = imgs.filter(image => image.alt === undefined);
  const emptyAlt = imgs.filter(image => image.alt?.trim() === '');
  index.set(rel, parsed);
  pages.push({ rel, title: title.length, h1: h1s.length, lang, desc: desc.length, imgs: imgs.length, missingAlt: missingAlt.length, emptyAlt: emptyAlt.length, missingAltSamples: missingAlt.slice(0, 3).map(image => image.tag) });
}

let checkedFragments = 0, brokenFragmentInstances = 0;
for (const [rel, page] of index) {
  const broken = [];
  const missingFragments = [];
  for (const href of page.links) {
    const result = fragments.checkLink(rel, href, p => files.has(p), p => index.get(p).anchors);
    if (result.id) checkedFragments++;
    if (!result.broken) continue;
    broken.push(href);
    if (result.id) {
      brokenFragmentInstances++;
      missingFragments.push({ href, target: result.target, id: result.id });
    }
  }
  if (broken.length) issues.push({ rel, broken, missingFragments });
}

const summary = {
  siteDir: site,
  pages: htmlFiles.length,
  missingTitle: pages.filter(p => !p.title).length,
  missingH1: pages.filter(p => !p.h1).length,
  missingLang: pages.filter(p => !p.lang).length,
  missingDescription: pages.filter(p => !p.desc).length,
  pagesWithBrokenLinks: issues.length,
  checkedFragments,
  brokenFragmentInstances,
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
  issues,
}, null, 2));

if (issues.length) {
  console.error(`audit-links: ${summary.brokenLinkInstances} broken internal link(s) on ${summary.pagesWithBrokenLinks} page(s)`);
  process.exitCode = 1;
}
