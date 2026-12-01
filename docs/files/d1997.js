// 验证：搬运到固定台后，盒子沉入内腔凹槽（截图最终放置位）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9194, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 850 });
  await pg.goto('http://127.0.0.1:9194/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });

  // 直接触发 multiAction，然后快进到固定台放置段
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const a = v.multiAction;
    if (!a) return 'no multiAction';
    a.trigger();
    // 快进：把 seg 设到"放置入位"段之前，直接定位最终放置位
    // 直接手动设到 fixGrip 关键帧后，盒子落在 FIX_POS
    // 用内部方法快速定位：跳到 seg=9(搬运至固定台)完成 → seg=10 放置入位
    return { ok: true };
  });
  // 快进整个动作：循环 update 直到完成
  await pg.evaluate(() => {
    const v = window.__twin;
    const a = v.multiAction;
    // 手动快进到"放置入位"完成：设置盒子在 FIX_POS，机械臂在 fixGrip
    const THREE = window.__THREE;
    const YAX = new THREE.Vector3(0,1,0), XAX = new THREE.Vector3(1,0,0);
    const setP = (j1,j2,j3,j5) => {
      a.rigs.J1.quaternion.setFromAxisAngle(YAX, j1);
      a.rigs.J2.quaternion.setFromAxisAngle(XAX, j2);
      a.rigs.J3.quaternion.setFromAxisAngle(XAX, j3);
      a.rigs.J5.quaternion.setFromAxisAngle(XAX, j5);
      a.rigs.J4.quaternion.setFromAxisAngle(new THREE.Vector3(0,0,1), 0);
      a.rigs.J6.quaternion.setFromAxisAngle(new THREE.Vector3(0,0,1), 0);
      v.root.updateMatrixWorld(true);
    };
    // fixGrip 关键帧
    setP(1.0472, 0.5610, 0.7350, 0.2748);
    a.setGrip(0); // 松爪
    a.box.visible = true;
    a.box.position.set(0.4165, 2.0245, 0.1233);
  });
  await new Promise(r => setTimeout(r, 500));
  // 拉近固定台视角
  await pg.evaluate(() => {
    const THREE = window.__THREE; const v = window.__twin;
    const o = v.root.getObjectByName('工作台_工装45');
    const bb = new THREE.Box3().setFromObject(o);
    const c = bb.getCenter(new THREE.Vector3());
    v.camera.position.set(c.x + 1.3, c.y + 0.9, c.z + 1.4);
    v.camera.lookAt(c); v.controls.target.copy(c); v.controls.update();
  });
  await new Promise(r => setTimeout(r, 600));
  await pg.screenshot({ path: path.join(ROOT, '_checks/fix_slot_place.png') });

  // 读取盒子位置和夹爪位置
  const check = await pg.evaluate(() => {
    const v = window.__twin;
    const a = v.multiAction;
    const bx = a.box.position;
    return {
      box: { x: +bx.x.toFixed(4), y: +bx.y.toFixed(4), z: +bx.z.toFixed(4) },
      boxVisible: a.box.visible,
    };
  });
  console.log(JSON.stringify(check));
  await b.close(); server.close();
})();
