const http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path');
const allowed = new Set([
  'index.html',
  'app.js',
  'engine.js',
  'routes.js',
  'route-ui.js',
  'worker.js',
  'map.js',
  'district.js',
  'mark.svg',
  'style.css',
]);
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.css': 'text/css',
};
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const file = url.pathname.slice(1) || 'index.html';
  if (!allowed.has(file)) {
    res.writeHead(404).end();
    return;
  }
  fs.readFile(path.join(__dirname, file), (e, body) => {
    if (e) {
      res.writeHead(404).end();
      return;
    }
    res
      .writeHead(200, {
        'Cache-Control': 'no-store',
        'Content-Type': types[path.extname(file)] + '; charset=utf-8',
      })
      .end(body);
  });
});
if (require.main === module)
  server.listen(4387, '127.0.0.1', () => console.log('http://127.0.0.1:4387/'));
module.exports = server;
