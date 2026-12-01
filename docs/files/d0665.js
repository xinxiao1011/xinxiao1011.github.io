// 隔离显示 FLOW_TOOL（夹爪部件替身）+ 法兰盘，确认吸取后挂载位置/朝向正确
// node flow_tool_isolate.js OUT.png SEG
const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const OUT = process.argv[2] || '_checks/flow_tool_isolate.png';
const SEG = parseInt(process.argv[3] || '3');

(async () => {
  await new Promise(r => server.listen(9186, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  await pg.goto('http://127.0.0.1:9186/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const info = await pg.evaluate((SEG) => {
    const v = window.__twin, THREE = window.__THREE, a = v.flowAction;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    a.trigger();
    let guard = 0;
    while (a.active && a.seg < SEG && guard < 4000) { a.update(1 / 60); guard++; }
    a.active = false;
    v.scene.updateMatrixWorld(true);

    // 只显示 FLOW_TOOL 组 + 法兰盘
    const tool = a.tool;
    const flange = v.root.getObjectByName('IRB_J6_FLANGE');
    const keep = new Set();
    if (tool) tool.traverse(o => { if (o.isMesh) keep.add(o); });
    if (flange) flange.traverse(o => { if (o.isMesh) keep.add(o); });
    const hide = o => { if (o.isMesh && !keep.has(o)) o.visible = false; };
    v.root.traverse(hide); v.scene.traverse(hide);
    for (const bt of (v.batches || [])) bt.visible = false;

    // 品红背景
    v.scene.background = new THREE.Color(0xff00ff); v.scene.fog = null;

    // 取 FLOW_TOOL 世界包围盒中心做取景目标
    const bb = new THREE.Box3().setFromObject(tool);
    const c = bb.getCenter(new THREE.Vector3());
    const size = bb.getSize(new THREE.Vector3());
    v.camera.fov = 30; v.camera.updateProjectionMatrix();
    v.camera.position.set(c.x + 0.16, c.y + 0.05, c.z + 0.16);
    v.controls.target.copy(c);
    v.controls.update(); v.camera.updateMatrixWorld(true);

    // 工具世界位置 + 法兰世界位置 + 包围盒
    const fl = new THREE.Box3().setFromObject(flange).getCenter(new THREE.Vector3());
    return {
      seg: a.seg, toolHeld: a.toolHeld,
      toolWorld: c.toArray().map(n => +n.toFixed(3)),
      toolSize: size.toArray().map(n => +n.toFixed(3)),
      flangeWorld: fl.toArray().map(n => +n.toFixed(3)),
    };
  }, SEG);
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(ROOT, OUT) });
  console.log(JSON.stringify(info));
  console.log('saved', OUT);
  await b.close(); server.close();
})();
