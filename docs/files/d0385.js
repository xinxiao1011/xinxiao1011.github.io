// 给机器人的六段各上一个荧光色，拍两张图，用来肉眼判断"哪一块是哪一段"（排查形状疑点）
// node arm_ids.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const W = 820, H = 940;
const COLOR = {
  IRB_BASE: 0xff2020, IRB_J1: 0x2060ff, IRB_J2_ARM: 0x00c040,
  IRB_J3_FORE: 0xffd000, IRB_J4_WRIST: 0xff00ff, IRB_J6_FLANGE: 0x00e0e0,
  IRB_LABEL: 0x000000, IRB_TAG: 0x000000,
};
(async () => {
  await new Promise(r => server.listen(9193, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9193/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));

  const info = await pg.evaluate((COLOR) => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      const nm = o.name || '';
      if (!/^IRB_/.test(nm)) { o.visible = false; return; }
      const key = Object.keys(COLOR).find(k => nm === k || nm.startsWith(k + '_'));
      const c = key ? COLOR[key] : 0x808080;
      o.material = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.05 });
      o.castShadow = false; o.receiveShadow = false;
    });
    v.grid.visible = false;
    document.querySelectorAll('.hud,.toolbar,#card-info,.lb-layer,.panel,#panel,.side,.top,.left,.right,.bottom').forEach(e => e.style.visibility = 'hidden');
    const st = v.stage;
    st.style.position = 'fixed'; st.style.left = '0'; st.style.top = '0';
    st.style.width = window.innerWidth + 'px'; st.style.height = window.innerHeight + 'px';
    st.style.zIndex = '99999';
    if (v._fit) v._fit();
    const bb = new THREE.Box3();
    v.scene.traverse(o => { if (o.isMesh && o.visible && /^IRB_/.test(o.name || '')) bb.expandByObject(o); });
    const ctr = bb.getCenter(new THREE.Vector3());
    const r = v.root.getObjectByName('RIG_J2');
    const j2 = r ? new THREE.Vector3().setFromMatrixPosition(r.matrixWorld) : null;
    return {
      c: [ctr.x, ctr.y, ctr.z],
      size: [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z],
      j2: j2 ? [j2.x, j2.y, j2.z] : null,
    };
  }, COLOR);
  console.log('BBOX', JSON.stringify(info));

  const VIEWS = [['id_right', Math.PI / 2, 0.05], ['id_iso', 0.86, 0.32]];
  const maxDim = Math.max(...info.size);
  const R = maxDim / (2 * Math.tan(14 * Math.PI / 180)) * 1.12;
  for (const [n, az, el] of VIEWS) {
    await pg.evaluate((c, R, az, el, W, H) => {
      const v = window.__twin;
      v.renderer.setSize(W, H, false);
      v.camera.aspect = W / H; v.camera.fov = 28; v.camera.updateProjectionMatrix();
      v.camera.position.set(c[0] + Math.sin(az) * R * Math.cos(el), c[1] + Math.sin(el) * R, c[2] + Math.cos(az) * R * Math.cos(el));
      v.controls.target.set(c[0], c[1], c[2]);
      v.controls.update(); v.camera.updateMatrixWorld(true);
    }, info.c, R, az, el, W, H);
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: path.join(ROOT, `_checks/${n}.png`), clip: { x: 0, y: 0, width: W, height: H } });
    console.log('shot', n);
  }
  await b.close(); server.close();
})();
