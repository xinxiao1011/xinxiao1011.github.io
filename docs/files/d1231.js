const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(8975, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  await pg.goto('http://127.0.0.1:8975/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    const clips = v.animations.map(c => ({ name: c.name, dur: c.duration, n: c.tracks.length, first: c.tracks.slice(0, 6).map(t => t.name) }));
    const names = new Set();
    v.scene.traverse(o => { if (o.name) names.add(o.name); });
    const rigs = [...names].filter(n => /RIG|J[1-6]/.test(n)).slice(0, 30);
    return { clips, rigs };
  });
  console.log(JSON.stringify(out, null, 1).slice(0, 3000));
  await b.close(); server.close();
})();
