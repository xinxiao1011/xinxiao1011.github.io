// 第 108 轮：把「夹爪位坑内」与「台板腹下」两个区域的所有网格列出来 + 出图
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
const OUT = path.join(ROOT, '_checks');
(async () => {
  await new Promise(r => server.listen(9381, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 820 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9381/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(600);
  await pg.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '#app > *:not(#stage), #stage > *:not(canvas){display:none !important;}';
    document.head.appendChild(st);
    const s = document.getElementById('stage');
    s.style.position = 'fixed'; s.style.left = '0'; s.style.top = '0'; s.style.width = '1000px'; s.style.height = '820px'; s.style.zIndex = '1';
    const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
    try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
    document.querySelectorAll('.overlay,.label3d,.lb').forEach(e => e.remove());
  });

  // ---- 区域清单 ----
  const dump = await pg.evaluate(() => {
    const v = window.__twin, TH = window.__THREE;
    const REG = { x0: -0.42, x1: 0.02, y0: 1.20, y1: 2.20, z0: 0.68, z1: 1.18 };
    const rows = [];
    v.scene.updateMatrixWorld(true);
    v.meshes.forEach(m => {
      if (!m.isMesh) return;
      const bb = new TH.Box3().setFromObject(m);
      if (bb.max.x < REG.x0 || bb.min.x > REG.x1 || bb.max.y < REG.y0 || bb.min.y > REG.y1 || bb.max.z < REG.z0 || bb.min.z > REG.z1) return;
      const g = m.geometry;
      const tris = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      const chain = []; let p = m.parent; while (p && chain.length < 5) { chain.push(p.name || p.type); p = p.parent; }
      rows.push({
        name: m.name, cn: m.userData.cn || '', mat: (m.material && m.material.name) || '', tris,
        vis: m.visible, chain: chain.join(' < '),
        bb: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(x => +x.toFixed(4)),
      });
    });
    rows.sort((a, b) => b.tris - a.tris);
    return { rows, total: v.meshes.length };
  });
  console.log('meshes in region:', dump.rows.length, ' / total', dump.total);
  for (const r of dump.rows) console.log(JSON.stringify(r));

  // ---- 出图 ----
  const SUC = [-0.4425, 2.10, 0.871], GRP = [-0.2025, 2.10, 0.9155];
  const shots = [
    ['grip_top', [0.001, 1, 0.001], GRP, 0.09, null],
    ['grip_iso', [0.55, 0.72, 0.42], GRP, 0.10, null],
    ['grip_below', [-0.20, -1, 0.55], [-0.2025, 2.02, 0.9155], 0.12, null],
    ['grip_low', [0.30, -0.25, 0.95], [-0.2025, 1.95, 0.9155], 0.20, null],
    ['under_wide', [0.45, -0.55, 0.70], [-0.30, 1.85, 0.90], 0.34, null],
    ['under_front', [0.02, -0.05, 1], [-0.30, 1.93, 0.9055], 0.26, null],
  ];
  for (const [nm, dir, tgt, half, clip] of shots) {
    await pg.evaluate((d, t, h, cl) => {
      const v = window.__twin, c = v.camera, TH = window.__THREE;
      v.scene.traverse(o => { if (o.isMesh && o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { m.clippingPlanes = []; m.needsUpdate = true; }); } });
      const tg = new TH.Vector3(t[0], t[1], t[2]);
      c.position.copy(new TH.Vector3(d[0], d[1], d[2]).normalize().multiplyScalar(1.6).add(tg));
      c.up.set(0, 1, 0); c.lookAt(tg);
      c.fov = 2 * Math.atan(h / 1.6) * 180 / Math.PI; c.updateProjectionMatrix();
      v.controls.target.copy(tg); v.controls.update(); v.renderer.render(v.scene, c);
    }, dir, tgt, half, clip);
    await wait(220);
    await pg.screenshot({ path: path.join(OUT, '_t108_' + nm + '.png') });
    console.log('shot', nm);
  }
  console.log('errs', errs);
  await b.close(); server.close();
})();
