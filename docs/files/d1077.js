// 按"蘑菇/倒T剖面"找吸盘：最底层一圈半径明显大于上方最细处
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9143, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9143/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const mm = 1 / 0.00238555;
    const res = [];
    for (const m of v.meshes) {
      if (!m.geometry || !m.geometry.attributes.position) continue;
      const bb = new THREE.Box3().setFromObject(m);
      const H = bb.max.y - bb.min.y; if (H < 0.01) continue;
      const pos = m.geometry.attributes.position;
      const vv = new THREE.Vector3();
      const N = 12, rad = new Array(N).fill(0);
      const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
      const step = Math.max(1, Math.floor(pos.count / 4000));
      for (let i = 0; i < pos.count; i += step) {
        vv.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        let k = Math.floor((vv.y - bb.min.y) / H * N); if (k < 0) k = 0; if (k >= N) k = N - 1;
        const r = Math.hypot(vv.x - cx, vv.z - cz);
        if (r > rad[k]) rad[k] = r;
      }
      const rmm = rad.map(r => r * mm);
      const above = Math.min(...rmm.slice(1, 5));
      const top = Math.max(...rmm.slice(6, 11));
      if (rmm[0] > 6 && rmm[0] < 45 && rmm[0] > 1.5 * above && above < 0.6 * top) {
        res.push({ n: m.name, cn: m.userData.cn || '', c: [cx, bb.min.y + H / 2, cz].map(n => +n.toFixed(3)), y0: +(bb.min.y).toFixed(3), prof: rmm.map(r => +r.toFixed(1)), H: +(H * mm).toFixed(1) });
      }
    }
    return res;
  });
  console.log(JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n{'));
  await b.close(); server.close();
})();
