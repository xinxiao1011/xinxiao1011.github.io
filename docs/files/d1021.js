// 列出传送带/固定台一带的部件，含尺寸与位置，找出“小物块”
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9151, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9151/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const mm = 1 / 0.00238555;
    const R = (n) => {
      const o = v.scene.getObjectByName(n);
      if (!o) return null;
      const bb = new THREE.Box3().setFromObject(o), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
      return { n, c: [c.x, c.y, c.z].map(x => +x.toFixed(3)), min: [bb.min.x, bb.min.y, bb.min.z].map(x => +x.toFixed(3)), max: [bb.max.x, bb.max.y, bb.max.z].map(x => +x.toFixed(3)), mm: [s.x * mm, s.y * mm, s.z * mm].map(x => +x.toFixed(0)) };
    };
    const info = { deck: R('工作台_台面04'), fix: R('工作台_工装45'), chip149: R('BELT_CHIP_0'), belt2: R('工作台_台面09') };
    // 传送带区域内的所有原始 mesh
    const rows = [];
    if (info.deck) {
      const dmin = info.deck.min, dmax = info.deck.max;
      for (const m of v.meshes) {
        if (!m.geometry) continue;
        const bb = new THREE.Box3().setFromObject(m), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
        if (c.x > dmin[0] - 0.15 && c.x < dmax[0] + 0.15 && c.z > dmin[2] - 0.15 && c.z < dmax[2] + 0.15 && c.y > dmin[1] - 0.1 && c.y < dmax[1] + 0.55) {
          rows.push({ n: m.name, cn: m.userData.cn || '', c: [c.x, c.y, c.z].map(x => +x.toFixed(3)), mm: [s.x * mm, s.y * mm, s.z * mm].map(x => +x.toFixed(0)), chip: !!m.userData.beltChip });
        }
      }
    }
    return { info, rows: rows.sort((a, b) => a.c[1] - b.c[1]) };
  });
  console.log('== 关键件 ==');
  for (const k of Object.keys(out.info)) console.log(k, JSON.stringify(out.info[k]));
  console.log('== 传送带区域部件 (' + out.rows.length + ') ==');
  for (const r of out.rows) console.log((r.chip ? '[CHIP] ' : '       ') + r.n + ' cn=' + r.cn + ' c=' + r.c.join(',') + ' mm=' + r.mm.join('×'));
  await b.close(); server.close();
})();
