// 只留「底座 + 回转座」两件，平视出 4 张 + 1 张俯视，用来看接缝真实形态
// node duo.js TAG [neck=0|1] [j1=0]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const TAG = process.argv[2] || 'duo';
const NECK = process.argv[3] === '0' ? false : true;
const J1 = +(process.argv[4] || 0);
const W = 820, H = 820;
(async () => {
  await new Promise(r => server.listen(9194, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  pg.on('pageerror', e => console.log('PAGEERR', String(e)));
  pg.on('console', m => { const t = m.text(); if (/Twin|error|Error/.test(t)) console.log('CONSOLE', t.slice(0, 300)); });
  await pg.goto('http://127.0.0.1:9194/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));

  const info = await pg.evaluate((W, H, NECK, J1) => {
    const v = window.__twin;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    document.querySelectorAll('.panel,.hud,.toolbar,.card-info,.topbar').forEach(e => e.style.display = 'none');
    const c = v.renderer.domElement;
    c.style.position = 'fixed'; c.style.left = '0'; c.style.top = '0';
    c.style.width = W + 'px'; c.style.height = H + 'px'; c.style.zIndex = '99999';
    v.renderer.setSize(W, H, false);
    v.camera.aspect = W / H; v.camera.fov = 20; v.camera.updateProjectionMatrix();
    v.root.getObjectByName('RIG_J1').rotation.set(0, J1 * Math.PI / 180, 0);
    v.scene.updateMatrixWorld(true);

    v.root.traverse(o => { if (o.isMesh && o.userData && o.userData.isBatch) o.visible = false; });
    const keep = new Set(['工作台_工装04', '机械臂_大臂02', 'NECK_FIX']);
    const under = o => { let p = o; while (p) { if (p.name && keep.has(p.name)) return true; p = p.parent; } return false; };
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry || (o.userData && o.userData.isBatch)) return;
      o.visible = under(o) && (NECK || o.name !== 'NECK_FIX');
    });

    const j = v.root.getObjectByName('RIG_J1').matrixWorld.elements;
    const jx = j[12], jz = j[14];
    const acc = { mn: [1e9, 1e9, 1e9], mx: [-1e9, -1e9, -1e9] };
    let topY = -1e9, nBase = 0;
    const rad = { min: 1e9, max: -1e9 };
    v.root.traverse(o => {
      if (!o.isMesh || !o.visible || !o.geometry || !o.geometry.attributes.position) return;
      const p = o.geometry.attributes.position, e = o.matrixWorld.elements;
      for (let i = 0; i < p.count; i++) {
        const x = e[0] * p.getX(i) + e[4] * p.getY(i) + e[8] * p.getZ(i) + e[12];
        const y = e[1] * p.getX(i) + e[5] * p.getY(i) + e[9] * p.getZ(i) + e[13];
        const z = e[2] * p.getX(i) + e[6] * p.getY(i) + e[10] * p.getZ(i) + e[14];
        acc.mn[0] = Math.min(acc.mn[0], x); acc.mx[0] = Math.max(acc.mx[0], x);
        acc.mn[1] = Math.min(acc.mn[1], y); acc.mx[1] = Math.max(acc.mx[1], y);
        acc.mn[2] = Math.min(acc.mn[2], z); acc.mx[2] = Math.max(acc.mx[2], z);
      }
    });
    // 底座顶面高度 + 底座半径
    const bs = v.root.getObjectByName('工作台_工装04');
    bs.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
      const p = o.geometry.attributes.position, e = o.matrixWorld.elements;
      for (let i = 0; i < p.count; i++) {
        const x = e[0] * p.getX(i) + e[4] * p.getY(i) + e[8] * p.getZ(i) + e[12];
        const y = e[1] * p.getX(i) + e[5] * p.getY(i) + e[9] * p.getZ(i) + e[13];
        const z = e[2] * p.getX(i) + e[6] * p.getY(i) + e[10] * p.getZ(i) + e[14];
        if (y > topY) topY = y;
        const r = Math.hypot(x - jx, z - jz); nBase++;
        if (r > rad.max) rad.max = r;
      }
    });
    return { mn: acc.mn, mx: acc.mx, topY: +topY.toFixed(4), jx: +jx.toFixed(4), jz: +jz.toFixed(4), rmax: +rad.max.toFixed(3), nBase };
  }, W, H, NECK, J1);
  console.log(JSON.stringify(info));
  console.log('NECKINFO', JSON.stringify(await pg.evaluate(() => (window.__twin.neckInfo || null))));

  const cx = (info.mn[0] + info.mx[0]) / 2, cz = (info.mn[2] + info.mx[2]) / 2;
  const hgt = info.mx[1] - info.mn[1], wid = Math.max(info.mx[0] - info.mn[0], info.mx[2] - info.mn[2]);
  const D = Math.max(hgt, wid) * 1.25 / (2 * Math.tan((20 * Math.PI / 180) / 2));
  const eyeY = info.topY + 0.10;
  const tgt = [cx, info.topY + 0.02, cz];
  const AZ = [0, 1.5708, 3.1416, -1.5708, 0.7];
  for (let i = 0; i < 5; i++) {
    const a = AZ[i], el = [-0.55, 0.55, -0.45, 0.55, 0.9][i];
    await pg.evaluate((p, t) => {
      const v = window.__twin;
      v.camera.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.updateProjectionMatrix(); v.controls.update(); v.camera.updateMatrixWorld(true);
    }, [cx + Math.sin(a) * D * Math.cos(el), eyeY + D * Math.sin(el), cz + Math.cos(a) * D * Math.cos(el)], tgt);
    await new Promise(r => setTimeout(r, 330));
    await pg.screenshot({ path: path.join(ROOT, `_checks/${TAG}_${i}.png`), clip: { x: 0, y: 0, width: W, height: H } });
  }
  console.log('ok', TAG, 'h', Math.round(hgt * 1000), 'w', Math.round(wid * 1000), 'D', D.toFixed(2));
  await b.close(); server.close();
})();
