// 单独显示「下料机械手」重建组，排除其他部件干扰，用来核对比例与结构
// 用法: node unload_solo.js <preset> [out.png] [labels]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });

const CEN = [0.95, 2.10, 2.17];
const SHOTS = {
  front: { p: [0.95, 2.52, -0.90], t: [0.95, 2.12, 2.17] },   // 正对 −z（实拍 2/3 的视角）
  side:  { p: [1.98, 2.46, 1.02], t: [0.95, 2.12, 2.17] },   // 右前 45° 近景
  top:   { p: [0.95, 5.10, 0.30], t: [0.95, 2.10, 2.17] },
  grip:  { p: [1.02, 2.12, 0.92], t: [1.15, 2.03, 2.11] },
  col:   { p: [0.72, 2.22, 1.05], t: [0.92, 2.10, 2.15] },
};
const NAME = process.argv[2] || 'front';
const OUT = process.argv[3] || ('_checks/solo_' + NAME + '.png');
const LAB = process.argv[4] === 'labels';
const S = SHOTS[NAME];
(async () => {
  await new Promise(r => server.listen(9222, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 900 });
  await pg.goto('http://127.0.0.1:9222/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  await pg.evaluate((S, lab) => {
    const v = window.__twin;
    let panelGroup = null;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(lab);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    // 只留新机器：合批后 mesh 是 scene 的直接子节点（不是 root 的），所以要遍历 scene
    v.scene.traverse(o => { if (o.isMesh) o.visible = false; });
    panelGroup = v.scene.getObjectByName('下料机械手');
    if (panelGroup) panelGroup.children.forEach(c => { c.visible = true; });
    v.scene.background = new window.__THREE.Color(0x2a3140);
    v.camera.position.set(S.p[0], S.p[1], S.p[2]);
    if (v.controls) { v.controls.target.set(S.t[0], S.t[1], S.t[2]); v.controls.update(); }
    v.camera.lookAt(S.t[0], S.t[1], S.t[2]);
  }, S, LAB);
  await new Promise(r => setTimeout(r, 450));
  console.log(await pg.evaluate(() => { const c = window.__twin.camera; return 'cam=(' + c.position.x.toFixed(2) + ',' + c.position.y.toFixed(2) + ',' + c.position.z.toFixed(2) + ') tgt=(' + window.__twin.controls.target.x.toFixed(2) + ',' + window.__twin.controls.target.y.toFixed(2) + ',' + window.__twin.controls.target.z.toFixed(2) + ')'; }));
  await pg.evaluate(() => document.querySelectorAll('.overlay').forEach(e => e.remove()));
  await pg.screenshot({ path: path.join(ROOT, OUT) });
  console.log('saved ' + OUT);
  await b.close(); server.close();
})();
