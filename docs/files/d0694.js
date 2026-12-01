// 末端夹爪特写：node grip_shot.js OUT.png [dist] [ax] [ay] [az]
// 相机绕「夹爪中心」旋转，便于多个角度核对形状。
// 环境变量：W H HIDE=0 保留标签 / GRID=1 打印夹爪世界包围盒
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/Desktop/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const OUT = process.argv[2] || '_checks/grip.png';
const DIST = parseFloat(process.argv[3] || '0.42');
const AX = parseFloat(process.argv[4] || '0.55'), AY = parseFloat(process.argv[5] || '0.18'), AZ = parseFloat(process.argv[6] || '0.82');
const W = parseInt(process.env.W || '1200'), H = parseInt(process.env.H || '1200');
const HIDE = process.env.HIDE !== '0';
(async () => {
  await new Promise(r => server.listen(9133, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9133/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const info = await pg.evaluate(async (DIST, AX, AY, AZ, HIDE) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.setAutoRotate(false);
    if (HIDE) { v.labelLayer.style.display = 'none'; v.toggleLabels && v.toggleLabels(false); }
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    const g = v.scene.getObjectByName('下料机械手');
    const m = v.scene.getObjectByName('下料机械手 · 白色夹爪');
    const bbM = m ? new THREE.Box3().setFromObject(m) : null;
    // 目标点：白色夹爪包围盒中心（旧模型塌成一块时也能对准）
    const t = new THREE.Vector3();
    if (bbM) bbM.getCenter(t); else t.set(1.16, 2.15, 2.07);
    t.y += 0.02;
    const dir = new THREE.Vector3(AX, AY, AZ).normalize();
    v.controls.minDistance = 0.001; v.controls.maxDistance = 1e4;
    v.camera.position.copy(t.clone().addScaledVector(dir, DIST));
    v.controls.target.copy(t);
    v.camera.updateProjectionMatrix(); v.controls.update();
    v.camera.updateMatrixWorld(true); v.scene.updateMatrixWorld(true);
    const r = v.renderer.domElement.getBoundingClientRect();
    const f = (bb) => bb ? [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(n => +n.toFixed(3)) : null;
    const bbG = g ? new THREE.Box3().setFromObject(g) : null;
    return { target: [+t.x.toFixed(3), +t.y.toFixed(3), +t.z.toFixed(3)], gripBB: f(bbM), armBB: f(bbG),
      rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] };
  }, DIST, AX, AY, AZ, HIDE);
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: OUT, clip: { x: info.rect[0], y: info.rect[1], width: info.rect[2], height: info.rect[3] } });
  console.log(JSON.stringify(info));
  await b.close(); server.close();
})();
