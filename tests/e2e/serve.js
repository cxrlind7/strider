// Sirve la página como GitHub Pages: docs/ en /strider/ y app/assets en /strider/app/ (solo para las pruebas).
const http = require('http'), fs = require('fs'), path = require('path');
const repo = path.join(__dirname, '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4', '.jpg': 'image/jpeg' };
http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const app = p.startsWith('/strider/app/');
  const root = path.join(repo, app ? 'app/assets' : 'docs');
  p = p.replace(app ? /^\/strider\/app\// : /^\/strider\//, '/');
  if (p.endsWith('/')) p += 'index.html';
  if (!app && p.startsWith('/superpowers/')) { res.writeHead(404); return res.end(); }
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(4173, '127.0.0.1');
