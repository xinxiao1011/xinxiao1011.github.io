// 在任意相机下把"区域内每个零件的名字"投影成屏幕文字，导出图 —— 用于看图认件
// node tagall.js OUT.png PX PY PZ TX TY TZ [x0 z0 x1 z1]
// 环境变量：W H（视口），FONT（字号，默认 11）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const [OUT, PX, PY, PZ, TX, TY, TZ] = [process.argv[2], ...process.argv.slice(3, 9).map(Number)];
const R = process.argv.slice(9, 13).map(Number);
const W = parseInt(process.env.W || '2400'), H = parseInt(process.env.H || '2000');
const FONT = parseInt(process.env.FONT || '12');
(async () => {
  await new Promise(r => server.listen(9193, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9193/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const info = await pg.evaluate(async (PX, PY, PZ, TX, TY, TZ, R, FONT) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.setAutoRotate(false);
    v.labelLayer.style.display = 'none'; v.toggleLabels && v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.controls.minDistance = 0.001; v.controls.maxDistance = 1e4;
    v.camera.position.set(PX, PY, PZ);
    v.controls.target.set(TX, TY, TZ);
    v.camera.updateProjectionMatrix(); v.controls.update();
    v.camera.updateMatrixWorld(true); v.scene.updateMatrixWorld(true);
    const rect = v.renderer.domElement.getBoundingClientRect();
    // 覆盖层
    const box = document.createElement('div');
    box.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;pointer-events:none;z-index:99;overflow:hidden`;
    document.body.append(box);
    const k = 1 / (v.normalizeScale || 1);
    const p = new THREE.Vector3();
    let n = 0;
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      // 几何中心
      const c = bb.getCenter(new THREE.Vector3());
      o.localToWorld(c);
      const w = [c.x, c.y, c.z];
      if (R.length === 4 && (w[0] < R[0] || w[0] > R[2] || w[2] < R[1] || w[2] > R[3])) return;
      p.copy(c).project(v.camera);
      if (p.z > 1) return;
      const sx = (p.x * 0.5 + 0.5) * rect.width, sy = (-p.y * 0.5 + 0.5) * rect.height;
      const d = document.createElement('div');
      const nm = o.name.replace(/^工作台_/, '').replace(/^机械臂_/, '臂_').replace(/^补_/, '');
      d.textContent = nm;
      const hue = (parseInt(nm.replace(/\D/g, ''), 10) || 0) % 12 * 30;
      d.style.cssText = `position:absolute;left:${sx.toFixed(0)}px;top:${sy.toFixed(0)}px;transform:translate(-50%,-50%);` +
        `font:${FONT}px/1.1 ui-monospace,Consolas,monospace;color:#00131f;background:hsla(${hue},90%,72%,.92);` +
        `padding:1px 3px;border-radius:3px;border:1px solid rgba(0,0,0,.35);white-space:nowrap`;
      box.append(d); n++;
    });
    return { n, rect: [Math.round(rect.left), Math.round(rect.top), Math.round(rect.width), Math.round(rect.height)] };
  }, PX, PY, PZ, TX, TY, TZ, R, FONT);
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: OUT, clip: { x: info.rect[0], y: info.rect[1], width: info.rect[2], height: info.rect[3] } });
  console.log(JSON.stringify(info));
  await b.close(); server.close();
})();
