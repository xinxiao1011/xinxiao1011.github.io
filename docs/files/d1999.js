// 最终视觉验证：盒子沉入固定台内腔的侧视/斜视截图
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9197, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9197/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => {
    const THREE = window.__THREE; const v = window.__twin;
    v.setAnimationPlaying(false);
    const a = v.multiAction;
    // 手动定位：盒子在 FIX_POS，机械臂 fixGrip 关键帧松爪
    const YAX = new THREE.Vector3(0,1,0), XAX = new THREE.Vector3(1,0,0), ZAX = new THREE.Vector3(0,0,1);
    a.rigs.J1.quaternion.setFromAxisAngle(YAX, 1.0472);
    a.rigs.J2.quaternion.setFromAxisAngle(XAX, 0.5610);
    a.rigs.J3.quaternion.setFromAxisAngle(XAX, 0.7350);
    a.rigs.J5.quaternion.setFromAxisAngle(XAX, 0.2748);
    a.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
    a.rigs.J6.quaternion.setFromAxisAngle(ZAX, 0);
    v.root.updateMatrixWorld(true);
    a.setGrip(0);
    a.box.visible = true;
    a.box.position.set(0.4165, 2.0245, 0.1233);
    // 相机
    v.controls.enabled = false;
    v.controls.enableDamping = false;
    const o = v.root.getObjectByName('工作台_工装45');
    const bb = new THREE.Box3().setFromObject(o);
    const c = bb.getCenter(new THREE.Vector3());
    v.camera.position.set(c.x + 1.1, c.y + 0.75, c.z + 1.2);
    v.camera.lookAt(c);
    v.camera.updateMatrixWorld(true);
  });
  await new Promise(r => setTimeout(r, 800));
  await pg.screenshot({ path: path.join(ROOT, '_checks/fix_slot_final.png') });
  await b.close(); server.close();
})();
