// 按材质名统计 mesh，并列出浅色（白/pla）小件的位置，用于定位用户截图里的白色端块。
// node list_mat.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/Desktop/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9142, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9142/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin, seen = new Set();
    const mats = new Map(), rows = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.name || seen.has(o.name)) return;
      seen.add(o.name);
      const m = o.material;
      const hex = m && m.color ? '#' + m.color.getHexString() : '';
      const mn = (m && m.name) || hex;
      if (!mats.has(mn)) mats.set(mn, { n: 0, hex, ex: [] });
      const e = mats.get(mn); e.n++; if (e.ex.length < 3) e.ex.push(o.name);
      if (!hex) return;
      const c = parseInt(hex.slice(1), 16);
      const r = (c >> 16) & 255, g = (c >> 8) & 255, bl = c & 255;
      const lum = 0.299 * r + 0.587 * g + 0.114 * bl;
      if (lum > 185) {
        const bb = new THREE.Box3().setFromObject(o);
        if (bb.isEmpty()) return;
        const cc = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
        if (s.y > 0.02 && s.y < 0.35 && cc.y > 0.5) rows.push({ name: o.name, hex, c: cc.toArray().map(n => +n.toFixed(3)), s: s.toArray().map(n => +n.toFixed(3)) });
      }
    });
    return { mats: [...mats.entries()].map(([k, d]) => `${k} (${d.hex}) x${d.n}  e.g. ${d.ex.join(' / ')}`), rows };
  });
  console.log('=== 材质 ==='); out.mats.forEach(s => console.log(s));
  console.log('=== 浅色小件 ===');
  out.rows.sort((a, p) => a.c[1] - p.c[1]).forEach(r => console.log(`${r.name.padEnd(28)} ${r.hex} c ${r.c.join(',')} s ${r.s.join(',')}`));
  await b.close(); server.close();
})();
