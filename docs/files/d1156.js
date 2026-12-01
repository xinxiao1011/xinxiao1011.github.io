const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9100, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9100/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const xf = (m, p) => {
      const e = m.elements;
      return [
        e[0]*p[0] + e[4]*p[1] + e[8]*p[2] + e[12],
        e[1]*p[0] + e[5]*p[1] + e[9]*p[2] + e[13],
        e[2]*p[0] + e[6]*p[1] + e[10]*p[2] + e[14]
      ];
    };
    const out = [];
    for (const L of v.labels) {
      const bb = L.bb, mw = L.mesh.matrixWorld;
      const pts = [];
      for (let i = 0; i < 8; i++) {
        pts.push(xf(mw, [
          (i & 1) ? bb.max.x : bb.min.x,
          (i & 2) ? bb.max.y : bb.min.y,
          (i & 4) ? bb.max.z : bb.min.z
        ]));
      }
      const mn = [0,1,2].map(k => Math.min(...pts.map(p => p[k])));
      const mx = [0,1,2].map(k => Math.max(...pts.map(p => p[k])));
      const t = L.spec.at || [0.5, 1, 0.5];
      const anc = xf(mw, [
        bb.min.x + (bb.max.x - bb.min.x) * t[0],
        bb.min.y + (bb.max.y - bb.min.y) * t[1],
        bb.min.z + (bb.max.z - bb.min.z) * t[2]
      ]);
      out.push({
        text: L.spec.text, node: L.mesh.name,
        wMin: mn.map(x => +x.toFixed(3)), wMax: mx.map(x => +x.toFixed(3)),
        anchor: anc.map(x => +x.toFixed(3)),
        verts: L.mesh.geometry.attributes.position.count
      });
    }
    return { rootScale: v.normalizeScale, rootPos: v.root.position.toArray().map(x => +x.toFixed(3)), rows: out };
  });
  console.log(JSON.stringify(info, null, 1));
  await b.close(); server.close();
})();
