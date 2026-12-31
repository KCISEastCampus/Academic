// Run in the site root. All requests are fulfilled locally. --css=PATH overlays home.css.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const arg = name => process.argv.find(a => a.startsWith('--' + name + '='))?.split('=').slice(1).join('=');
const site = path.resolve(arg('site-dir') || '_site');
const css = arg('css') && path.resolve(arg('css'));
const origin = 'http://127.0.0.1';
const views = [[320,0],[375,0],[901,0],[1366,0],[320,24],[375,24],[390,24],[681,24],[768,27],[901,27],[1025,27],[1280,27],[1440,27]];
async function localFiles(route) {
  const req = route.request();
  const url = new URL(req.url());
  if (req.method() !== 'GET') return route.abort();
  if (url.pathname.startsWith('/api/') || ['fetch','xhr'].includes(req.resourceType())) return route.fulfill({ json: {} });
  if (url.origin !== origin) return route.abort();
  const name = decodeURIComponent(url.pathname.slice(1)) + (url.pathname.endsWith('/') ? 'index.html' : '');
  const file = path.resolve(site, name);
  if (!file.startsWith(site + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404 });
  return route.fulfill({ path: css && name === 'assets/css/home.css' ? css : file });
}

async function measure([rootSize, theme, revision]) {
  const root = document.documentElement;
  root.style.fontSize = rootSize ? rootSize + 'px' : '';
  root.dataset.bsTheme = theme;
  await document.fonts.ready;
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const failures = [];
  const textBoxes = element => {
    const boxes = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node; (node = walker.nextNode());) {
      if (!node.data.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      boxes.push(...range.getClientRects());
    }
    return boxes;
  };
  const intersects = (a,b) => Math.min(a.right,b.right) - Math.max(a.left,b.left) > 1 &&
    Math.min(a.bottom,b.bottom) - Math.max(a.top,b.top) > 1;
  const links = document.querySelectorAll(revision ? '.revision-material' : '.course-directory .modern-subject-card');
  if (!links.length) throw Error('Missing rendered directory');
  let minCopy = Infinity, overlapCount = 0;
  for (const link of links) {
    const id = link.id || link.pathname;
    const copy = link.querySelector(revision ? ':scope > span' : '.card-copy');
    const other = revision ? link.parentElement.querySelector('.revision-check') : link.querySelector('.unit-codes');
    const box = link.getBoundingClientRect();
    const text = textBoxes(copy);
    if (!text.length || !box.width || box.left < -1 || box.right > root.clientWidth + 1) failures.push(id + ' off screen');
    minCopy = Math.min(minCopy, Math.round(copy.getBoundingClientRect().width));
    if (other && text.some(t => intersects(t, other.getBoundingClientRect()))) {
      failures.push(id + ' text overlaps ' + other.className);
      overlapCount++;
    }
    if (text.some(t => t.right > box.right + 1 || t.left < box.left - 1)) failures.push(id + ' outside link');
    if (!revision && copy.clientWidth < parseFloat(getComputedStyle(root).fontSize) * 3) failures.push(id + ' title column under 3rem');
  }
  return { minCopy, overlapCount, links: links.length, failures };
}

(async () => {
  const browser = await chromium.launch({ args: ['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND'] });
  try {
    const page = await browser.newPage({ serviceWorkers: 'block', reducedMotion: 'reduce' });
    await page.route('**/*', localFiles);
    let total = 0, failed = 0, checked = 0;
    for (const lang of ['', '/zh']) {
      for (const url of ['/', '/alevel/', '/igcse/', '/revision/']) {
        const res = await page.goto(origin + lang + url);
        if (!res.ok()) throw Error('Missing page ' + lang + url);
        for (const [width, size] of views) {
          await page.setViewportSize({width, height: 800});
          const theme = (total++ % 2) ? 'dark' : 'light';
          const result = await page.evaluate(measure, [size, theme, url === '/revision/']);
          checked += result.links;
          if (result.failures.length) failed++;
          console.log(JSON.stringify({url:lang + url,width,size,theme,...result}));
        }
      }
    }
    console.log(JSON.stringify({total, failed, checked}));
    if (failed) process.exitCode = 1;
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
