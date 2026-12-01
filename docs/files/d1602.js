// 打开页面即截图（不摆姿态，验证构造里设的待机零位）：整机默认视角 + 机械臂特写
// node rest_default.js <tag>
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const TAG = process.argv[2] || 'rd';
(async () => {
  await new Promise(r => server.listen(9196, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1360, height: 900 });
  await pg.goto('http://127.0.0.1:9196/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1400));

  const st = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const g = n => v.root.getObjectByName(n);
    const deg = r => +(r * 180 / Math.PI).toFixed(2);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(g('RIG_J2').getWorldQuaternion(new THREE.Quaternion())).normalize();
    const fo = new THREE.Vector3(0, 0, 1).applyQuaternion(g('RIG_J3').getWorldQuaternion(new THREE.Quaternion())).normalize();
    return {
      J1: deg(g('RIG_J1').rotation.y), J2: deg(g('RIG_J2').rotation.x),
      J3: deg(g('RIG_J3').rotation.x), J5: deg(g('RIG_J5').rotation.x),
      elbowDeg: +(up.angleTo(fo) * 180 / Math.PI).toFixed(2),
      upperFromUp: +(up.angleTo(new THREE.Vector3(0, 1, 0)) * 180 / Math.PI).toFixed(2),
      foreFromUp: +(fo.angleTo(new THREE.Vector3(0, 1, 0)) * 180 / Math.PI).toFixed(2),
    };
  });
  console.log('IDLE', JSON.stringify(st));

  await pg.screenshot({ path: path.join(ROOT, `_checks/${TAG}_default.png`) });

  for (const [name, az, el, k] of [['u', 0.62, 0.12, 1.15], ['side', 1.32, 0.10, 1.15], ['w', 0.95, 0.30, 2.05]]) {
    await pg.evaluate((az, el, k) => {
      const v = window.__twin, THREE = window.__THREE;
      v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
      const st = v.stage;
      st.style.position = 'fixed'; st.style.left = '0'; st.style.top = '0';
      st.style.width = window.innerWidth + 'px'; st.style.height = window.innerHeight + 'px';
      st.style.zIndex = '99999';
      if (v._fit) v._fit();
      document.querySelectorAll('.hud,.toolbar,#card-info,.lb-layer,.panel,#panel,.side,.top,.left,.right,.bottom').forEach(e => e.style.visibility = 'hidden');
      const bb = new THREE.Box3();
      v.scene.traverse(o => { if (o.isMesh && /^IRB_/.test(o.name || '') && o.visible) bb.expandByObject(o); });
      const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
      const maxd = Math.max(sz.x, sz.y, sz.z);
      const R = maxd / (2 * Math.tan(14 * Math.PI / 180)) * k;
      v.renderer.setSize(window.innerWidth, window.innerHeight, false);
      v.camera.aspect = window.innerWidth / window.innerHeight; v.camera.fov = 28; v.camera.updateProjectionMatrix();
      v.camera.position.set(c.x + Math.sin(az) * R * Math.cos(el), c.y + Math.sin(el) * R, c.z + Math.cos(az) * R * Math.cos(el));
      v.controls.target.copy(c); v.controls.update(); v.camera.updateMatrixWorld(true);
    }, az, el, k);
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: path.join(ROOT, `_checks/${TAG}_${name}.png`) });
    console.log('shot', name);
  }
  await b.close(); server.close();
})();
