#!/usr/bin/env node
// Static audit of generated HTML: flags <img> tags without explicit
// width/height attributes (CLS risk). Informational report; exit 0 unless
// the site directory does not exist.
import fs from 'node:fs';
import fragments from './link-fragments.cjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const siteArg = process.argv.find(arg => arg.startsWith('--site-dir='));
const positional = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '';
const site = path.resolve(scriptDir, '..', siteArg ? siteArg.slice('--site-dir='.length) : (positional || '_site'));

if (!fs.existsSync(site)) {
  console.error(`audit-images: site directory not found: ${site}`);
  process.exit(1);
}

const stats = [];
async function walk(dir) {
  for (const e of await fs.promises.readdir(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await walk(full);
    else if (e.isFile() && e.name.endsWith('.html')) {
      const rel = '/' + path.relative(site, full).replaceAll('\\', '/');
      const { images } = fragments.indexHtml(await fs.promises.readFile(full, 'utf8'));
      const noDims = images.filter(img => !img.width || !img.height);
      if (noDims.length) stats.push({ rel, total: images.length, noDims: noDims.length, samples: noDims.slice(0, 2).map(img => img.tag) });
    }
  }
}
await walk(site);

const totalNoDims = stats.reduce((n, x) => n + x.noDims, 0);
console.log(JSON.stringify({
  summary: { siteDir: site, pages: stats.length, totalNoDims },
  top: stats.sort((a, b) => b.noDims - a.noDims).slice(0, 25),
}, null, 2));
