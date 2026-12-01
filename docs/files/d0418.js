// 第 109 轮：新台体腹下清点（有没有从旧模型里残留下来的夹爪/吸盘/托架）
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
  await new Promise(r => server.listen(9395, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 820 });
  await pg.goto('http://127.0.0.1:9395/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(600);
  const res = await pg.evaluate(() => {
    const v = window.__twin, TH = window.__THREE;
    v.scene.updateMatrixWorld(true);
    const REG = { x0: -0.95, x1: -0.07, y0: 1.20, y1: 1.66, z0: 0.64, z1: 1.09 };  // 台板底面以下的空中区域
    const out = [];
    const a = new TH.Vector3(), b2 = new TH.Vector3(), c = new TH.Vector3(), ctr = new TH.Vector3();
    v.scene.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
      const bb = new TH.Box3().setFromObject(o);
      if (bb.max.x < REG.x0 || bb.min.x > REG.x1 || bb.max.y < REG.y0 || bb.min.y > REG.y1 || bb.max.z < REG.z0 || bb.min.z > REG.z1) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index, m = o.matrixWorld;
      let n = 0; const mn = [9, 9, 9], mx = [-9, -9, -9];
      const total = idx ? idx.count : pos.count;
      for (let i = 0; i < total; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(m); b2.fromBufferAttribute(pos, i1).applyMatrix4(m); c.fromBufferAttribute(pos, i2).applyMatrix4(m);
        ctr.set((a.x + b2.x + c.x) / 3, (a.y + b2.y + c.y) / 3, (a.z + b2.z + c.z) / 3);
        if (ctr.x > REG.x0 && ctr.x < REG.x1 && ctr.y > REG.y0 && ctr.y < REG.y1 && ctr.z > REG.z0 && ctr.z < REG.z1) {
          n++;
          for (const p of [a, b2, c]) {
            mn[0] = Math.min(mn[0], p.x); mn[1] = Math.min(mn[1], p.y); mn[2] = Math.min(mn[2], p.z);
            mx[0] = Math.max(mx[0], p.x); mx[1] = Math.max(mx[1], p.y); mx[2] = Math.max(mx[2], p.z);
          }
        }
      }
      if (n) out.push({ n: o.name, cn: o.userData.cn || '', hit: n, bb: [mn[0], mn[1], mn[2], mx[0], mx[1], mx[2]].map(x => +x.toFixed(4)) });
    });
    return out;
  });
  console.log('腹下区域命中：');
  for (const r of res) console.log('  ' + JSON.stringify(r));
  if (!res.length) console.log('  （空的）');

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
  const shots = [
    ['t109_below', [0.10, -0.95, 0.28], [-0.50, 1.85, 0.87], 0.42],
    ['t109_below2', [-0.7, -0.5, -0.7], [-0.50, 1.80, 0.87], 0.42],
  ];
  for (const [nm, d, t, h] of shots) {
    await pg.evaluate((dir, tgt, half) => {
      const v = window.__twin, c = v.camera, TH = window.__THREE;
      const tg = new TH.Vector3(tgt[0], tgt[1], tgt[2]);
      c.position.copy(new TH.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(1.7).add(tg));
      c.up.set(0, 1, 0); c.lookAt(tg);
      c.fov = 2 * Math.atan(half / 1.7) * 180 / Math.PI; c.updateProjectionMatrix();
      v.controls.target.copy(tg); v.controls.update(); v.renderer.render(v.scene, c);
    }, d, t, h);
    await wait(240);
    await pg.screenshot({ path: path.join(OUT, nm + '.png') });
    console.log('shot', nm);
  }
  await b.close(); server.close();
})();
