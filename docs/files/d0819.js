const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
});
const A = process.argv.slice(2);
const cam = [+A[0], +A[1], +A[2]], tgt = [+A[3], +A[4], +A[5]], nm = A[6] || 'k_label';
const RX = [+(A[7]||0.2), +(A[8]||1.1)], RY = [+(A[9]||-2.1), +(A[10]||-0.8)], RZ = [+(A[11]||0.85), +(A[12]||1.75)];
(async () => {
  await new Promise(r => server.listen(8993, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:8993/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const list = await pg.evaluate((cam, tgt, RX, RY, RZ) => {
    const v = window.__twin, s = v.normalizeScale, p = v.root.position;
    v.animActions.forEach(a => { a.paused = false; a.play(); });
    v.mixer.setTime(0);
    v.animActions.forEach(a => { a.paused = true; });
    v.scene.updateMatrixWorld(true);
    const cv = b => [p.x + b[0] * s, p.y + b[2] * s, p.z - b[1] * s];
    const C = cv(cam), T = cv(tgt);
    v.controls.minDistance = 0.05;
    v.camera.position.set(C[0], C[1], C[2]);
    v.controls.target.set(T[0], T[1], T[2]);
    v.camera.updateProjectionMatrix(); v.controls.update(); v.camera.updateMatrixWorld(true);
    const rect = v.renderer.domElement.getBoundingClientRect();
    const out = [];
    v.meshes.forEach(m => {
      if (!/^工作台_/.test(m.name)) return;
      m.geometry.computeBoundingBox();
      const bx = m.geometry.boundingBox;
      const c = bx.min.clone().add(bx.max).multiplyScalar(0.5).applyMatrix4(m.matrixWorld);
      // 转回模型坐标
      const mx = (c.x - p.x) / s, my = -(c.z - p.z) / s, mz = (c.y - p.y) / s;
      if (mx < RX[0] || mx > RX[1] || my < RY[0] || my > RY[1] || mz < RZ[0] || mz > RZ[1]) return;
      const vp = c.clone().project(v.camera);
      if (vp.z > 1) return;
      const sx = rect.left + (vp.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-vp.y * 0.5 + 0.5) * rect.height;
      if (sx < rect.left || sx > rect.right || sy < rect.top || sy > rect.bottom) return;
      out.push({ n: m.name, x: sx, y: sy, m: [+mx.toFixed(3), +my.toFixed(3), +mz.toFixed(3)] });
    });
    return out;
  }, cam, tgt, RX, RY, RZ);
  console.log('### 标注件数', list.length);
  list.sort((a, b) => b.y - a.y).forEach(o => console.log('  ' + o.n.padEnd(18), o.m.join(','), ' px', o.x.toFixed(0), o.y.toFixed(0)));
  // 叠加文字
  await pg.evaluate((list) => {
    const box = document.createElement('div');
    box.id = 'lbl';
    box.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999;font:11px/1.15 monospace';
    list.forEach(o => {
      const d = document.createElement('div');
      d.textContent = o.n.replace('工作台_', '');
      d.style.cssText = `position:absolute;left:${o.x}px;top:${o.y}px;transform:translate(-50%,-50%);color:#ff0;background:rgba(0,0,0,.62);padding:1px 3px;border-radius:2px;white-space:nowrap`;
      box.appendChild(d);
    });
    document.body.appendChild(box);
  }, list);
  await new Promise(r => setTimeout(r, 300));
  await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
  console.log('SHOT', nm);
  await b.close(); server.close();
})();
