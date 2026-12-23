// Optional cross-platform launcher. Only the local studio page is served.
const http = require('node:http');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {execFile} = require('node:child_process');
const page = readFileSync(join(__dirname, 'index.html'));
const server = http.createServer((req, res) => {
  const valid = req.method === 'GET' || req.method === 'HEAD';
  const ok = valid && ['/', '/index.html'].includes(req.url.split('?')[0]);
  res.writeHead(ok ? 200 : valid ? 404 : 405, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': ok ? page.length : 0,
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
    'Cache-Control': 'no-store'
  });
  res.end(ok && req.method === 'GET' ? page : undefined);
});
let port = 8784;
function start(){server.listen(port,'127.0.0.1')}
server.on('error', err => {
  if (port && ['EADDRINUSE','EACCES'].includes(err.code)) { port=0; start(); }
  else throw err;
});
server.once('listening', () => {
  const address = 'http://127.0.0.1:'+server.address().port+'/';
  console.log('Matter Lab - Water 04\n'+address+'\nKeep this window open. Press Ctrl+C to stop.');
  if (process.env.MATTER_LAB_NO_OPEN === '1') return;
  const [app,...args] = process.platform === 'win32'
    ? ['rundll32.exe','url.dll,FileProtocolHandler']
    : [process.platform === 'darwin' ? 'open' : 'xdg-open'];
  execFile(app,[...args,address],error => {
    if (error) console.log('Open the address above in your browser.');
  });
});
start();
