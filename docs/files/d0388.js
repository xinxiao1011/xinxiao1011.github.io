// 机器人在实际流程关键帧下的姿态截图（看有没有撞台面/龙门/盒子）
// node arm_poses.js <tag>
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const TAG = process.argv[2] || 'p';
const W = 1100, H = 820;
(async () => {
  await new Promise(r => server.listen(9198, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9198/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));

  const POSES = {
    rest: { j1: 0.2098, j2: 0.0000, j3: 0.0000, j5: Math.PI / 2 },   // 第 98 轮：待机零位（大臂竖直/小臂水平/90°）
    srcGrip: { j1: 2.7667, j2: 0.3837, j3: 0.7631, j5: 0.4239 },
    beltGrip: { j1: 0.8904, j2: 0.9650, j3: -0.2787, j5: 0.8845 },
    fixGrip: { j1: 1.0483, j2: 0.4472, j3: 0.7353, j5: 0.3883 },
    toolGrip: { j1: 0.1721, j2: 0.8640, j3: 0.3030, j5: 0.4038 },
  };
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

  for (const [name, p] of Object.entries(POSES)) {
    await pg.evaluate((p) => {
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
      const j1 = v.root.getObjectByName('RIG_J1');
      const c = new THREE.Vector3(); j1.getWorldPosition(c);
      v.camera.fov = 42; v.camera.aspect = 1100 / 820; v.camera.updateProjectionMatrix();
      v.camera.position.set(c.x + 3.6, c.y + 2.5, c.z + 3.4);
      v.controls.target.set(c.x - 0.35, c.y + 0.75, c.z - 0.55);
      v.controls.update();
    }, p);
    await new Promise(r => setTimeout(r, 380));
    await pg.screenshot({ path: path.join(ROOT, `_checks/${TAG}_${name}.png`), clip: { x: 0, y: 0, width: W, height: H } });
    console.log('shot', name);
  }
  await b.close(); server.close();
})();
