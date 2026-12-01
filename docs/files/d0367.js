// 验证：真实点击 HMI 控制台能触发取放动作
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9183, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  await pg.goto('http://127.0.0.1:9183/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  // 把 HMI 的世界中心投影到屏幕坐标
  const pos = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const hmi = v.root.getObjectByName('工作台_工装71');
    const c = new THREE.Box3().setFromObject(hmi).getCenter(new THREE.Vector3());
    // 朝向 HMI 的相机
    v.camera.position.set(c.x + 2.2, c.y + 1.6, c.z + 2.2);
    v.controls.target.set(c.x, c.y, c.z);
    v.controls.update();
    v.camera.updateMatrixWorld(true);
    const proj = c.clone().project(v.camera);
    const r = v.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (proj.x * 0.5 + 0.5) * r.width, y: r.top + (-proj.y * 0.5 + 0.5) * r.height, c: [c.x, c.y, c.z] };
  });
  console.log('HMI screen pos', pos);

  // 点击 HMI
  await pg.mouse.click(pos.x, pos.y);
  await new Promise(r => setTimeout(r, 600));
  const state = await pg.evaluate(() => {
    const a = window.__twin.action;
    return { active: a.active, seg: a.seg, boxVisible: a.box.visible };
  });
  console.log('after click:', JSON.stringify(state));
  await pg.screenshot({ path: path.join(ROOT, '_checks/act_hmi_click.png') });

  await b.close(); server.close();
})();
