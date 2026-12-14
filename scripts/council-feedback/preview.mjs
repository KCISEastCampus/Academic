// Preview the built site at loopback only. No suggestions are written to production.
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, createReadStream, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, extname, sep } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import worker from './worker.mjs';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
const DB = { prepare(sql) {
  const statement = db.prepare(sql);
  return { bind(...args) { return { run: () => statement.run(...args) }; } };
}};
const root = fileURLToPath(new URL('../../_site/', import.meta.url));
const port = Number(process.env.PORT || 4317);
const host = '127.0.0.1:' + port;
const mime = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml',
  '.woff':'font/woff','.woff2':'font/woff2','.wasm':'application/wasm','.pdf':'application/pdf','.ico':'image/x-icon'
};
const run = promisify(execFile);
const server = http.createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  try {
    if (req.headers.host !== host || !req.url.startsWith('/') || req.url.startsWith('//')) {
      res.writeHead(400);return res.end();
    }
    const url = new URL(req.url, 'http://' + host);
    if (url.pathname === '/student-council/api/feedback') {
      const request = new Request(url, {method:req.method,headers:req.headers,
        ...(['GET','HEAD'].includes(req.method) ? {} : {body:req,duplex:'half'})});
      const result = await worker.fetch(request, {DB,LOCAL:'yes'});
      res.writeHead(result.status,Object.fromEntries(result.headers));
      return res.end(Buffer.from(await result.arrayBuffer()));
    }
    if (!['GET','HEAD'].includes(req.method)) {res.writeHead(405);return res.end();}
    if (url.pathname === '/academic-forum/api/state') {
      // Fetch only the existing public status, never proxy a submission or a request header.
      const {stdout} = await run('curl', ['-fsS','-m','6','https://academic.kcisec.site/academic-forum/api/state'], {windowsHide:true});
      const {open,mask,paused} = JSON.parse(stdout);
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({open,mask,paused}));
    }
    let file = resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!(file + sep).startsWith(root) || file.includes('\0')) throw Error();
    if (statSync(file).isDirectory()) {
      if (!url.pathname.endsWith('/')) {
        res.writeHead(308, {Location:url.pathname + '/' + url.search});return res.end();
      }
      file=resolve(file,'index.html');
    }
    const stat = statSync(file);
    if (!stat.isFile()) throw Error();
    res.writeHead(200,{'Content-Type':mime[extname(file)] || 'application/octet-stream','Content-Length':stat.size});
    if (req.method === 'HEAD') return res.end();
    createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  } catch { res.writeHead(404);res.end('Not found'); }
});
server.listen(port,'127.0.0.1',()=>console.log('http://'+host+'/zh/student-council/'));
