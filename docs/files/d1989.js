// 第 109 轮：列出点胶阀 group 全部子件 + 台面足迹内所有可见件（不受高度限制）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9392, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9392/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(500);
  const res = await pg.evaluate(() => {
    const v = window.__twin, TH = window.__THREE;
    const F = { x0: -0.97, x1: -0.05, z0: 0.62, z1: 1.12 };
    const out = { valveChild: [], footprint: [] };
    const dv = v.dispenseValve;
    if (dv && dv.group) {
      dv.group.traverse(o => {
        if (!o.isMesh) return;
        const bb = new TH.Box3().setFromObject(o);
        out.valveChild.push({ name: o.name, vis: o.visible,
          bb: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(x => +x.toFixed(4)) });
      });
      const vb = new TH.Box3().setFromObject(dv.group);
      out.valveBB = [vb.min.x, vb.min.y, vb.min.z, vb.max.x, vb.max.y, vb.max.z].map(x => +x.toFixed(4));
    }
    v.scene.updateMatrixWorld(true);
    v.meshes.forEach(m => {
      if (!m.isMesh) return;
      const bb = new TH.Box3().setFromObject(m);
      // xz 完全在足迹内，且在台面附近（不限制上限）
      if (!(bb.min.x > F.x0 && bb.max.x < F.x1 && bb.min.z > F.z0 && bb.max.z < F.z1)) return;
      if (bb.max.y < 1.6) return;
      out.footprint.push({ name: m.name, mat: (m.material && m.material.name) || '', vis: m.visible,
        bb: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(x => +x.toFixed(4)) });
    });
    return out;
  });
  console.log('=== 点胶阀 group 包围盒', JSON.stringify(res.valveBB));
  for (const r of res.valveChild) console.log('  ' + JSON.stringify(r));
  console.log('=== 足迹内 mesh', res.footprint.length);
  for (const r of res.footprint) console.log('  ' + JSON.stringify(r));
  await b.close(); server.close();
})();
