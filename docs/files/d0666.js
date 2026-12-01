// 流程视觉验证：跑流程到关键段并截图（相机对准机械臂/目标点）
// node flow_verify.js OUT.png SEG [cx cy cz dx dy dz]
const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
const OUT = process.argv[2] || '_checks/flow_verify.png';
const SEG = parseInt(process.argv[3] || '3');
// 相机：目标点 + 偏移（默认对准机械臂中部）
const TX = parseFloat(process.argv[4] || '0.5'), TY = parseFloat(process.argv[5] || '1.8'), TZ = parseFloat(process.argv[6] || '0.0');
const DX = parseFloat(process.argv[7] || '1.6'), DY = parseFloat(process.argv[8] || '0.4'), DZ = parseFloat(process.argv[9] || '1.2');

(async () => {
  await new Promise(r => server.listen(9185, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  await pg.goto('http://127.0.0.1:9185/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const st = await pg.evaluate((SEG) => {
    const v = window.__twin, THREE = window.__THREE, a = v.flowAction;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    a.trigger();
    let guard = 0;
    while (a.active && a.seg < SEG && guard < 4000) { a.update(1 / 60); guard++; }
    a.active = false;
    v.scene.updateMatrixWorld(true);
    // 关键对象世界坐标
    const tool = a.tool ? a.tool.position.toArray().map(n => +n.toFixed(3)) : null;
    const box = a.box ? a.box.position.toArray().map(n => +n.toFixed(3)) : null;
    return {
      seg: a.seg, gripMounted: a.gripMounted, toolHeld: a.toolHeld, held: a.held,
      toolPos: tool, boxPos: box, boxVisible: a.box.visible,
      gripPoint: a.gripPoint ? a.gripPoint().toArray().map(n => +n.toFixed(3)) : null,
    };
  }, SEG);
  await pg.evaluate((TX, TY, TZ, DX, DY, DZ) => {
    const v = window.__twin, THREE = window.__THREE;
    const p = new THREE.Vector3(TX, TY, TZ);
    v.camera.position.set(p.x + DX, p.y + DY, p.z + DZ);
    v.controls.target.set(p.x, p.y, p.z);
    v.controls.update(); v.camera.updateMatrixWorld(true);
  }, TX, TY, TZ, DX, DY, DZ);
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(ROOT, OUT) });
  console.log(JSON.stringify(st));
  console.log('saved', OUT);
  await b.close(); server.close();
})();
