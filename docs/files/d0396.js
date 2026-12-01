// 机器人局部特写：肩部 / 肘部 / 腕部，各两个角度
// node arm_zoom.js <tag> [J2deg] [J3deg]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const TAG = process.argv[2] || 'z';
const J2 = (parseFloat(process.argv[3] ?? '-25')) * Math.PI / 180;
const J3 = (parseFloat(process.argv[4] ?? '40')) * Math.PI / 180;
const W = 760, H = 760;
(async () => {
  await new Promise(r => server.listen(9194, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9194/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const anchors = await pg.evaluate((J2, J3) => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    v.root.getObjectByName('RIG_J1').rotation.set(0, 0, 0);
    v.root.getObjectByName('RIG_J2').rotation.set(J2, 0, 0);
    v.root.getObjectByName('RIG_J3').rotation.set(J3, 0, 0);
    for (const n of ['RIG_J4', 'RIG_J5', 'RIG_J6']) { const o = v.root.getObjectByName(n); if (o) o.rotation.set(0, 0, 0); }
    v.scene.updateMatrixWorld(true);
    v.scene.traverse(o => { if (o.isMesh && !/^IRB_|补_夹爪/.test(o.name || '')) o.visible = false; });
    v.grid.visible = false;
    document.querySelectorAll('.hud,.toolbar,#card-info,.lb-layer,.panel,#panel,.side,.top,.left,.right,.bottom').forEach(e => e.style.visibility = 'hidden');
    const st = v.stage;
    st.style.position = 'fixed'; st.style.left = '0'; st.style.top = '0';
    st.style.width = window.innerWidth + 'px'; st.style.height = window.innerHeight + 'px'; st.style.zIndex = '99999';
    if (v._fit) v._fit();
    const g = n => { const p = new THREE.Vector3(); v.root.getObjectByName(n).getWorldPosition(p); return [p.x, p.y, p.z]; };
    return { J2: g('RIG_J2'), J3: g('RIG_J3'), J6: g('RIG_J6'), J1: g('RIG_J1') };
  }, J2, J3);

  const SHOTS = [
    ['shoulder_f', anchors.J2, 0.62, 0.06, 1.55],
    ['shoulder_i', anchors.J2, 1.20, 0.30, 1.55],
    ['elbow_f', anchors.J3, 0.30, 0.10, 1.45],
    ['elbow_i', anchors.J3, 1.35, 0.28, 1.45],
    ['wrist_i', anchors.J6, 0.95, 0.24, 1.05],
    ['wrist_s', anchors.J6, 1.62, 0.06, 1.05],
    ['base_i', [anchors.J1[0], anchors.J1[1] + 0.25, anchors.J1[2]], 0.85, 0.14, 1.70],
  ];
  for (const [n, t, az, el, d] of SHOTS) {
    await pg.evaluate((t, az, el, d, W, H) => {
      const v = window.__twin;
      v.renderer.setSize(W, H, false);
      v.camera.aspect = W / H; v.camera.fov = 30; v.camera.updateProjectionMatrix();
      v.camera.position.set(t[0] + Math.sin(az) * d * Math.cos(el), t[1] + Math.sin(el) * d, t[2] + Math.cos(az) * d * Math.cos(el));
      v.controls.target.set(t[0], t[1], t[2]);
      v.controls.update(); v.camera.updateMatrixWorld(true);
    }, t, az, el, d, W, H);
    await new Promise(r => setTimeout(r, 360));
    await pg.screenshot({ path: path.join(ROOT, `_checks/${TAG}_${n}.png`), clip: { x: 0, y: 0, width: W, height: H } });
    console.log('shot', n);
  }
  await b.close(); server.close();
})();
