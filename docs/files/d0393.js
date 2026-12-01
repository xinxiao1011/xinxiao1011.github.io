// 机器人外形取证：指定姿态，输出正面/左面/右面/背面/斜45/俯视，自动按包围盒取景
// node arm_shots.js <tag> [J2deg] [J3deg] [J1deg]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const TAG = process.argv[2] || 'x';
const J2 = (parseFloat(process.argv[3] ?? '0')) * Math.PI / 180;
const J3 = (parseFloat(process.argv[4] ?? '0')) * Math.PI / 180;
const J1 = (parseFloat(process.argv[5] ?? '0')) * Math.PI / 180;
const W = 820, H = 940;
const D = Math.PI / 180;
(async () => {
  await new Promise(r => server.listen(9191, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9191/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));

  const bbox = await pg.evaluate((J1, J2, J3) => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    const r1 = v.root.getObjectByName('RIG_J1'), r2 = v.root.getObjectByName('RIG_J2'), r3 = v.root.getObjectByName('RIG_J3');
    r1.rotation.set(0, J1, 0); r2.rotation.set(J2, 0, 0); r3.rotation.set(J3, 0, 0);
    // 腕部归零
    for (const n of ['RIG_J4', 'RIG_J5', 'RIG_J6']) {
      const o = v.root.getObjectByName(n); if (o) o.rotation.set(0, 0, 0);
    }
    v.scene.updateMatrixWorld(true);
    // 只留机器人
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      const nm = o.name || '';
      if (!/^IRB_|补_夹爪/.test(nm)) o.visible = false;
    });
    v.grid.visible = false;
    document.querySelectorAll('.hud,.toolbar,#card-info,.lb-layer,.panel,#panel,.side,.top,.left,.right,.bottom').forEach(e => e.style.visibility = 'hidden');
    // 关键：直接改舞台尺寸（应用里有 ResizeObserver 盯着舞台，改画布样式会被它拉回去，
    // 结果画面被横向拉伸）。改舞台 → 观察器自动把 renderer 设成同一尺寸。
    const st = v.stage;
    st.style.position = 'fixed'; st.style.left = '0'; st.style.top = '0';
    st.style.width = window.innerWidth + 'px'; st.style.height = window.innerHeight + 'px';
    st.style.zIndex = '99999';
    if (v._fit) v._fit();
    const bb = new THREE.Box3();
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      if (!/^IRB_/.test(o.name || '')) return;
      bb.expandByObject(o);
    });
    const ctr = bb.getCenter(new THREE.Vector3());
    return {
      c: [ctr.x, ctr.y, ctr.z],
      size: [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z],
    };
  }, J1, J2, J3);
  console.log('BBOX', JSON.stringify(bbox));

  const maxDim = Math.max(bbox.size[0], bbox.size[1], bbox.size[2]);
  const R = maxDim / (2 * Math.tan(14 * Math.PI / 180)) * 1.12;
  const cx = bbox.c[0], cy = bbox.c[1], cz = bbox.c[2];
  const VIEWS = [
    ['front', 0, 0.03],           // 正前（+Z 看向 -Z）
    ['right', Math.PI / 2, 0.03], // 右侧
    ['left', -Math.PI / 2, 0.03], // 左侧
    ['back', Math.PI, 0.03],
    ['iso', 0.86, 0.32],
    ['iso2', -0.72, 0.26],
    ['top', 0.0, 1.30],
  ];
  for (const [n, az, el] of VIEWS) {
    await pg.evaluate((cx, cy, cz, R, az, el, W, H) => {
      const v = window.__twin;
      // 应用层有尺寸观察器会把 renderer 拉回舞台尺寸，每张图前都重设一次
      v.renderer.setSize(W, H, false);
      v.camera.aspect = W / H; v.camera.fov = 28; v.camera.updateProjectionMatrix();
      v.camera.position.set(cx + Math.sin(az) * R * Math.cos(el), cy + Math.sin(el) * R, cz + Math.cos(az) * R * Math.cos(el));
      v.controls.target.set(cx, cy, cz);
      v.controls.update(); v.camera.updateMatrixWorld(true);
    }, cx, cy, cz, R, az, el, W, H);
    await new Promise(r => setTimeout(r, 400));
    if (n === 'front') {
      const st = await pg.evaluate(() => { const v = window.__twin; return { rs: v.renderer.getSize(new window.__THREE.Vector2()).toArray(), asp: v.camera.aspect, d: v.camera.position.distanceTo(v.controls.target) }; });
      console.log('STATE', JSON.stringify(st));
    }
    await pg.screenshot({ path: path.join(ROOT, `_checks/${TAG}_${n}.png`), clip: { x: 0, y: 0, width: W, height: H } });
    console.log('shot', n);
  }
  await b.close(); server.close();
})();
