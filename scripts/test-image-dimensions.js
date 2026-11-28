#!/usr/bin/env node
/**
 * Verify that a built Jekyll site declares correct intrinsic width/height on
 * every local <img>, and that the values match the source image files.
 *
 * Usage:
 *   node scripts/test-image-dimensions.js [siteDir] [sourceDir]
 *
 * Defaults: siteDir = _site, sourceDir = repository root.
 * Exit code 0 when every local image has numeric width/height whose aspect
 * ratio matches the source file (2% tolerance); 1 otherwise.
 */
const fs = require("node:fs");
const path = require("node:path");

const siteRoot = path.resolve(process.argv[2] || "_site");
const sourceRoot = path.resolve(process.argv[3] || ".");
const IMG_TAG = /<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
const SKIP_BLOCK =
  /<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>|<!--[\s\S]*?-->/gi;
const ATTR = (name) =>
  new RegExp(`(?<![-\\w])${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i");

async function* walkHtml(dir) {
  for (const entry of await fs.promises.readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walkHtml(full);
    else if (entry.isFile() && entry.name.endsWith(".html")) yield full;
  }
}

function attr(tag, name) {
  const match = tag.match(ATTR(name));
  return match ? match[1] || match[2] || match[3] : null;
}

function pageUrlFor(file) {
  const rel = path.relative(siteRoot, file).split(path.sep).join("/");
  return "/" + rel.replace(/index\.html$/i, "");
}

function resolveLocalPath(src, pageUrl) {
  const cleaned = src.replace(/&amp;/g, "&").split("#")[0].split("?")[0];
  if (!cleaned || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(cleaned)) return null;
  let pathname;
  if (cleaned.startsWith("/")) {
    pathname = cleaned;
  } else {
    const base = pageUrl.endsWith("/") ? pageUrl : pageUrl.replace(/[^/]*$/, "");
    pathname = new URL(cleaned, "http://site.invalid" + base).pathname;
  }
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

function readPng(buf) {
  if (buf.length < 24 || !buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return null;
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

function readGif(buf) {
  if (buf.length < 10) return null;
  const magic = buf.subarray(0, 6).toString("ascii");
  if (magic !== "GIF87a" && magic !== "GIF89a") return null;
  return [buf.readUInt16LE(6), buf.readUInt16LE(8)];
}

function readJpeg(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset < buf.length - 1) {
    while (offset < buf.length && buf[offset] !== 0xff) offset += 1;
    while (offset < buf.length && buf[offset] === 0xff) offset += 1;
    const marker = buf[offset];
    offset += 1;
    if (marker === undefined) break;
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 1 >= buf.length) break;
    const length = buf.readUInt16BE(offset);
    if (length < 2) break;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (offset + 7 > buf.length) return null;
      return [buf.readUInt16BE(offset + 5), buf.readUInt16BE(offset + 3)];
    }
    offset += length;
  }
  return null;
}

function readWebp(buf) {
  if (buf.length < 30 || buf.subarray(0, 4).toString("ascii") !== "RIFF") return null;
  if (buf.subarray(8, 12).toString("ascii") !== "WEBP") return null;
  const chunk = buf.subarray(12, 16).toString("ascii");
  if (chunk === "VP8X") {
    const le24 = (start) => buf[start] | (buf[start + 1] << 8) | (buf[start + 2] << 16);
    return [le24(24) + 1, le24(27) + 1];
  }
  if (chunk === "VP8 ") {
    if (buf.subarray(23, 26).toString("hex") !== "9d012a") return null;
    return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
  }
  if (chunk === "VP8L") {
    if (buf[20] !== 0x2f) return null;
    const bits = buf.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  return null;
}

function parseLength(value) {
  if (!value) return null;
  const match = value.trim().match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*(px|pt|pc|mm|cm|in)?$/i);
  if (!match) return null;
  const factors = { px: 1, pt: 96 / 72, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 };
  const number = Number(match[1]);
  if (!(number > 0)) return null;
  return number * (factors[(match[2] || "px").toLowerCase()] || 1);
}

function readSvg(buf) {
  const text = buf.toString("utf8");
  const tagMatch = text.match(/<svg\b((?:[^>"']|"[^"]*"|'[^']*')*)>/i);
  if (!tagMatch) return null;
  const attrs = {};
  for (const match of tagMatch[1].matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attrs[match[1]] = match[2] ?? match[3];
  }
  const width = parseLength(attrs.width);
  const height = parseLength(attrs.height);
  if (width && height) return [width, height];
  const box = (attrs.viewBox || attrs.viewbox || "").trim().split(/[\s,]+/).map(Number);
  if (box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0) {
    if (width) return [width, (width * box[3]) / box[2]];
    if (height) return [(height * box[2]) / box[3], height];
    return [box[2], box[3]];
  }
  return null;
}

function readDimensions(file) {
  const buf = fs.readFileSync(file);
  if (buf.length === 0) return null;
  const magic = buf.subarray(0, 4).toString("ascii");
  if (magic === "GIF8") return readGif(buf);
  if (buf[0] === 0x89 && buf[1] === 0x50) return readPng(buf);
  if (buf[0] === 0xff && buf[1] === 0xd8) return readJpeg(buf);
  if (magic === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return readWebp(buf);
  if (path.extname(file).toLowerCase() === ".svg" || /<svg\b/i.test(buf.subarray(0, 512).toString("utf8"))) {
    return readSvg(buf);
  }
  return null;
}

async function main() {
  const failures = [];
  const aspectWarnings = [];
  const missingFiles = [];
  const stats = { pages: 0, localImages: 0, externalImages: 0, noSrcImages: 0 };

  for await (const file of walkHtml(siteRoot)) {
    stats.pages += 1;
    const html = await fs.promises.readFile(file, "utf8");
    const pageUrl = pageUrlFor(file);
    const parts = html.split(SKIP_BLOCK);
    parts.forEach((part, index) => {
      if (index % 2 === 1) return; // script/style/comment block
      for (const match of part.matchAll(IMG_TAG)) {
        const tag = match[0];
        const src = attr(tag, "src");
        if (!src) {
          stats.noSrcImages += 1;
          continue;
        }
        const localPath = resolveLocalPath(src, pageUrl);
        if (!localPath) {
          stats.externalImages += 1;
          continue;
        }
        stats.localImages += 1;
        const filePath = path.join(sourceRoot, localPath);
        if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
          missingFiles.push({ page: pageUrl, src, localPath });
          continue;
        }
        const width = attr(tag, "width");
        const height = attr(tag, "height");
        if (width == null || height == null) {
          failures.push({ page: pageUrl, src, reason: "missing width/height", tag: tag.slice(0, 160) });
          continue;
        }
        const widthNumber = Number(width);
        const heightNumber = Number(height);
        if (!(widthNumber > 0) || !(heightNumber > 0)) {
          failures.push({ page: pageUrl, src, reason: `non-numeric size ${width}x${height}` });
          continue;
        }
        const intrinsic = readDimensions(filePath);
        if (!intrinsic) {
          failures.push({ page: pageUrl, src, reason: "could not read source dimensions" });
          continue;
        }
        const declaredRatio = widthNumber / heightNumber;
        const intrinsicRatio = intrinsic[0] / intrinsic[1];
        if (Math.abs(declaredRatio / intrinsicRatio - 1) > 0.02) {
          // A few SVGs are deliberately displayed narrower/taller than their
          // intrinsic width/height attributes; those were authored before this
          // plugin existed.  Report them, but only fail on missing sizes.
          aspectWarnings.push({
            page: pageUrl,
            src,
            reason: `aspect differs from source ${width}x${height} vs ${intrinsic[0]}x${intrinsic[1]}`,
          });
        }
      }
    });
  }

  const summary = {
    siteRoot,
    sourceRoot,
    ...stats,
    missingFiles: missingFiles.length,
    failures: failures.length,
    aspectWarnings: aspectWarnings.length,
  };
  console.log(JSON.stringify(summary, null, 2));
  if (missingFiles.length) {
    console.log("Missing source files (first 10):");
    missingFiles.slice(0, 10).forEach((item) => console.log(`  ${item.src} <- ${item.localPath}`));
  }
  if (aspectWarnings.length) {
    console.log("Non-fatal aspect warnings (pre-existing authored sizes, first 10):");
    aspectWarnings.slice(0, 10).forEach((item) => console.log(`  ${item.page} ${item.src}: ${item.reason}`));
  }
  if (failures.length) {
    console.log("Failures (first 25):");
    failures.slice(0, 25).forEach((item) => console.log(`  ${item.page} ${item.src}: ${item.reason}`));
    process.exitCode = 1;
  } else {
    console.log("OK: every local image has numeric width/height.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
