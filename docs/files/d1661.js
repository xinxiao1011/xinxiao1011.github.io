// 识别扫描效果截图：强制点亮 FLOW_SCAN，固定机位拍传送带
// node scan_shot.js OUT.png PX PY PZ TX TY TZ
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const [OUT, PX, PY, PZ, TX, TY, TZ] = [process.argv[2], ...process.argv.slice(3, 9).map(Number)];
const W = parseInt(process.env.W || '1100'), H = parseInt(process.env.H || '850');
(async () => {
  await new Promise(r => server.listen(9215, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9215/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const info = await pg.evaluate(async (PX, PY, PZ, TX, TY, TZ) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin, a = v.flowAction;
    v.setAutoRotate(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    if (v.toggleLabels) v.toggleLabels(false);

    // 强制识别效果到扫描中段
    a.box.visible = true;
    a.box.position.set(0.9610, 2.0656, 0.7600);
    a.scan.visible = true;
    a.scanPlane.position.y = 2.0656 + 0.015 + 0.135 * 0.55;
    a.scanPlane.material.opacity = 0.22;
    a.scanEdges.material.opacity = 0.95;

    v.controls.minDistance = 0.001; v.controls.maxDistance = 1e4;
    v.camera.position.set(PX, PY, PZ);
    v.controls.target.set(TX, TY, TZ);
    v.camera.updateProjectionMatrix(); v.controls.update();
    v.camera.updateMatrixWorld(true); v.scene.updateMatrixWorld(true);
    const r = v.renderer.domElement.getBoundingClientRect();
    return { rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      scanBox: new THREE.Box3().setFromObject(a.scan).getSize(new THREE.Vector3()).toArray().map(n => +n.toFixed(3)) };
  }, PX, PY, PZ, TX, TY, TZ);
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: OUT, clip: { x: info.rect[0], y: info.rect[1], width: info.rect[2], height: info.rect[3] } });
  console.log(JSON.stringify(info));
  await b.close(); server.close();
})();
