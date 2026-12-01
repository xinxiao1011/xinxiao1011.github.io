/** 第 140 轮：把两片白爪单独拎出来看（正对 / 侧视 / 斜视），带盒子做参照 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9679;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d);
  });
});
const OUT = 'tools/qa/_scratch/round140';

(async () => {
  fs.mkdirSync(path.join(ROOT, OUT), { recursive: true });
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3200));

  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, arm = v.unloadArm;
    fa.trigger();
    for (let i = 0; i < 40000; i++) {
      fa.update(1 / 60);
      if (fa.stage === 8 && fa.seg === 5 && (fa.state().local || 0) > 0.98) break;
      if (fa.stage > 8 || !fa.active) break;
    }
    /* 只留白爪 + 盒子 + 地面隐掉 */
    const keep = new Set();
    arm.jawParts.forEach(p => keep.add(p.m));
    fa.box.traverse(o => { if (o.isMesh) keep.add(o); });
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      if (keep.has(o)) return;
      if (/BATCH|地面|floor/i.test(o.name)) { o.visible = false; return; }
      o.visible = false;
    });
    /* UI 全隐 */
    const cv = document.querySelector('canvas');
    document.querySelectorAll('body *').forEach(e => { if (e === cv || e.contains(cv)) return; e.style.visibility = 'hidden'; });
    v.toggleLabels && v.toggleLabels(false);
    v.controls.minDistance = 0.01; v.controls.maxDistance = 60;
    /* 局部尺寸换算：白爪各件在世界里的包围盒 */
    const boxes = arm.jawParts.map(p => {
      const bb = new T.Box3().setFromObject(p.m);
      return { name: p.m.name, size: [+(bb.max.x - bb.min.x).toFixed(4), +(bb.max.y - bb.min.y).toFixed(4), +(bb.max.z - bb.min.z).toFixed(4)] };
    });
    const bbBox = new T.Box3().setFromObject(fa.box);
    return { boxes, boxSize: [+(bbBox.max.x - bbBox.min.x).toFixed(4), +(bbBox.max.y - bbBox.min.y).toFixed(4), +(bbBox.max.z - bbBox.min.z).toFixed(4)], jaw: arm.jawParts.map(p => +p.m.position.z.toFixed(3)) };
  });
  console.log(JSON.stringify(info));

  const C = [0.916, 2.075, 1.5135];
  const shots = [
    ['q_front.png', [C[0] + 0.42, C[1] + 0.02, C[2] + 0.004], [C[0], C[1] + 0.01, C[2]], [0, 1, 0]],
    ['q_side.png', [C[0] + 0.004, C[1] + 0.02, C[2] + 0.42], [C[0], C[1] + 0.01, C[2]], [0, 1, 0]],
    ['q_iso.png', [C[0] + 0.30, C[1] + 0.22, C[2] + 0.30], [C[0], C[1] + 0.0, C[2]], [0, 1, 0]],
  ];
  for (const [name, cam, tgt, up] of shots) {
    await pg.evaluate((cam, tgt, up) => {
      const v = window.__twin, T = window.__THREE;
      v.camera.up.set(up[0], up[1], up[2]);
      v.camera.position.set(cam[0], cam[1], cam[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(new T.Vector3(tgt[0], tgt[1], tgt[2]));
      v.controls.update(); v.camera.updateMatrixWorld(true);
    }, cam, tgt, up);
    await new Promise(r => setTimeout(r, 300));
    await pg.screenshot({ path: path.join(ROOT, OUT, name) });
  }
  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
