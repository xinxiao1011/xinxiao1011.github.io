// 静止姿态候选试摆：全套场景 + 两个机位，输出肘部「大臂轴—小臂轴」真实夹角
// node rest_pose_try.js <tag>
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const TAG = process.argv[2] || 'rt';
const W = 900, H = 1000;
const D = Math.PI / 180;
const POSES = {
  cur:   { j1: 0.2098, j2: -0.2738, j3: 0.6670, j5: 1.1776 },
  b:     { j1: 0.2098, j2: -0.2738, j3: 0.0000, j5: 1.1776 },
  c:     { j1: 0.2098, j2: 0.0000, j3: 0.0000, j5: 1.1776 },
  c90:   { j1: 0.2098, j2: 0.0000, j3: 0.0000, j5: Math.PI / 2 },
  cl:    { j1: 0.2098, j2: 0.0000, j3: 0.0000, j5: 0.35 },
};
(async () => {
  await new Promise(r => server.listen(9194, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9194/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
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
    const info = await pg.evaluate((p, W, H) => {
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
      const g = n => v.root.getObjectByName(n);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(g('RIG_J2').getWorldQuaternion(new THREE.Quaternion())).normalize();
      const fo = new THREE.Vector3(0, 0, 1).applyQuaternion(g('RIG_J3').getWorldQuaternion(new THREE.Quaternion())).normalize();
      const ang = +(up.angleTo(fo) * 180 / Math.PI).toFixed(2);
      // 机器人整体包围盒
      const bb = new THREE.Box3();
      v.scene.traverse(o => { if (o.isMesh && /^IRB_/.test(o.name || '') && o.visible) bb.expandByObject(o); });
      const c = bb.getCenter(new THREE.Vector3());
      const sz = bb.getSize(new THREE.Vector3());
      return { ang, c: c.toArray().map(x => +x.toFixed(3)), size: sz.toArray().map(x => +x.toFixed(3)), top: +bb.max.y.toFixed(3) };
    }, p, W, H);
    console.log(name, JSON.stringify(info));

    // 机位一：用户视角特写（前左、略低）
    for (const [view, az, el, k] of [['u', 0.62, 0.12, 1.15], ['w', 0.95, 0.30, 2.05]]) {
      await pg.evaluate((c, sz, az, el, k, W, H) => {
        const v = window.__twin;
        const maxd = Math.max(sz[0], sz[1], sz[2]);
        const Rr = maxd / (2 * Math.tan(14 * Math.PI / 180)) * k;
        v.renderer.setSize(W, H, false);
        v.camera.aspect = W / H; v.camera.fov = 28; v.camera.updateProjectionMatrix();
        v.camera.position.set(c[0] + Math.sin(az) * Rr * Math.cos(el), c[1] + Math.sin(el) * Rr, c[2] + Math.cos(az) * Rr * Math.cos(el));
        v.controls.target.set(c[0], c[1], c[2]);
        v.controls.update(); v.camera.updateMatrixWorld(true);
      }, info.c, info.size, az, el, k, W, H);
      await new Promise(r => setTimeout(r, 350));
      await pg.screenshot({ path: path.join(ROOT, `_checks/${TAG}_${name}_${view}.png`), clip: { x: 0, y: 0, width: W, height: H } });
    }
    console.log('shot', name);
  }
  await b.close(); server.close();
})();
