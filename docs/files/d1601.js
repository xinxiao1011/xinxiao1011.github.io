// 静止姿态「修正前 / 修正后」同机位对比（固定相机，只换关节角）
// node rest_compare.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const W = 900, H = 1000;
const OLD = { j1: 0.2098, j2: -0.2738, j3: 0.6670, j5: 1.1776 };
const NEW = { j1: 0.2098, j2: 0.0000, j3: 0.0000, j5: Math.PI / 2 };
(async () => {
  await new Promise(r => server.listen(9206, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9206/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));

  // 相机：用户截图的视角（前左、略低），距离按「修正后」包围盒固定，两张图共用
  const cam = await pg.evaluate((p) => {
    const v = window.__twin, THREE = window.__THREE;
    const YAX = new THREE.Vector3(0, 1, 0), XAX = new THREE.Vector3(1, 0, 0), ZAX = new THREE.Vector3(0, 0, 1);
    const R = v.flowAction.rigs;
    R.J1.quaternion.setFromAxisAngle(YAX, p.j1);
    R.J2.quaternion.setFromAxisAngle(XAX, p.j2);
    R.J3.quaternion.setFromAxisAngle(XAX, p.j3);
    R.J5.quaternion.setFromAxisAngle(XAX, p.j5);
    R.J4.quaternion.setFromAxisAngle(ZAX, 0);
    R.J6.quaternion.setFromAxisAngle(ZAX, p.j1);
    v.scene.updateMatrixWorld(true);
    const bb = new THREE.Box3();
    v.scene.traverse(o => { if (o.isMesh && /^IRB_/.test(o.name || '') && o.visible) bb.expandByObject(o); });
    const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    // 取景按「竖直跨度 + 水平跨度」一起算，否则以深度为最大尺寸时顶部会被切掉
    const half = Math.tan(14 * Math.PI / 180);
    const dv = (sz.y / 2) / half;
    const dh = Math.max(sz.x, sz.z) / 2 / (half * (900 / 1000));
    const dist = Math.max(dv, dh) * 1.22;
    return { c: c.toArray(), dist };
  }, NEW);

  await pg.evaluate((W, H) => {
    const v = window.__twin;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    const st = v.stage;
    st.style.position = 'fixed'; st.style.left = '0'; st.style.top = '0';
    st.style.width = window.innerWidth + 'px'; st.style.height = window.innerHeight + 'px';
    st.style.zIndex = '99999';
    if (v._fit) v._fit();
    document.querySelectorAll('.hud,.toolbar,#card-info,.lb-layer,.panel,#panel,.side,.top,.left,.right,.bottom').forEach(e => e.style.visibility = 'hidden');
  }, W, H);

  for (const [tag, p] of [['old', OLD], ['new', NEW]]) {
    await pg.evaluate((p, c, dist, W, H) => {
      const v = window.__twin, THREE = window.__THREE;
      const YAX = new THREE.Vector3(0, 1, 0), XAX = new THREE.Vector3(1, 0, 0), ZAX = new THREE.Vector3(0, 0, 1);
      const R = v.flowAction.rigs;
      R.J1.quaternion.setFromAxisAngle(YAX, p.j1);
      R.J2.quaternion.setFromAxisAngle(XAX, p.j2);
      R.J3.quaternion.setFromAxisAngle(XAX, p.j3);
      R.J5.quaternion.setFromAxisAngle(XAX, p.j5);
      R.J4.quaternion.setFromAxisAngle(ZAX, 0);
      R.J6.quaternion.setFromAxisAngle(ZAX, p.j1);
      v.scene.updateMatrixWorld(true);
      const az = 1.25, el = 0.10;
      v.renderer.setSize(W, H, false);
      v.camera.aspect = W / H; v.camera.fov = 28; v.camera.updateProjectionMatrix();
      v.camera.position.set(c[0] + Math.sin(az) * dist * Math.cos(el), c[1] + Math.sin(el) * dist, c[2] + Math.cos(az) * dist * Math.cos(el));
      v.controls.target.set(c[0], c[1] - 0.02, c[2]); v.controls.update(); v.camera.updateMatrixWorld(true);
    }, p, cam.c, cam.dist, W, H);
    await new Promise(r => setTimeout(r, 400));
    // 截图前最后一次锁死画布尺寸 + 立即重画：应用层 ResizeObserver 会把 renderer 拉回舞台尺寸，
    // 不锁就会出现「相机参数一样、像素密度不一样」的假缩放
    const st = await pg.evaluate((W, H) => {
      const v = window.__twin;
      v.renderer.setSize(W, H, false);
      v.camera.aspect = W / H; v.camera.updateProjectionMatrix();
      v.renderer.render(v.scene, v.camera);
      const sz = v.renderer.getSize(new window.__THREE.Vector2()).toArray();
      return { fov: v.camera.fov, size: sz, d: +v.camera.position.distanceTo(v.controls.target).toFixed(3) };
    }, W, H);
    console.log('shot', tag, JSON.stringify(st));
    await pg.screenshot({ path: path.join(ROOT, `_checks/rest96_${tag}.png`), clip: { x: 0, y: 0, width: W, height: H } });
  }
  await b.close(); server.close();
})();
