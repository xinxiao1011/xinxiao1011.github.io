// 取爪瞬间截图：把动作推进到「机械臂已到末端放置台上方」，冻结后拍近景，
// 用来判断台面上的夹爪替身与腕部是否穿模（替身此时本来已被隐藏，这里手动点亮）。
// node pick_shot.js OUT.png PX PY PZ TX TY TZ [T]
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
const T = parseFloat(process.argv[9] || '0.70');
const W = parseInt(process.env.W || '1100'), H = parseInt(process.env.H || '850');
(async () => {
  await new Promise(r => server.listen(9217, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9217/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const info = await pg.evaluate(async (PX, PY, PZ, TX, TY, TZ, T) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin, a = v.flowAction;
    v.setAutoRotate(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    if (v.toggleLabels) v.toggleLabels(false);

    a.trigger();
    // 第 1 段（接近末端放置台）推进到 T 比例，然后冻结
    let guard = 0;
    while (a.active && a.seg === 0 && guard < 2000) { a.update(1 / 120); guard++; }
    a.active = false;                       // 冻结位姿（不调用 stop，避免回位）
    if (a.standIn) a.standIn.visible = true;  // 台面替身已于第 44 轮删除

    v.controls.minDistance = 0.001; v.controls.maxDistance = 1e4;
    v.camera.position.set(PX, PY, PZ);
    v.controls.target.set(TX, TY, TZ);
    v.camera.updateProjectionMatrix(); v.controls.update();
    v.camera.updateMatrixWorld(true); v.scene.updateMatrixWorld(true);

    const grip = new THREE.Box3().setFromObject(a.standIn);
    let inter = 0, names = [];
    for (const m of v.meshes) {
      if (!m.isMesh || !m.geometry) continue;
      if (!/^IRB_|^补_夹爪/.test(m.name)) continue;
      if (a.gripParts.includes(m)) continue;
      const bb = new THREE.Box3().setFromObject(m);
      if (bb.intersectsBox(grip)) { inter++; names.push(m.name); }
    }
    const r = v.renderer.domElement.getBoundingClientRect();
    return { guard, seg: a.seg, t: +a.t.toFixed(2),
      gripMinY: +grip.min.y.toFixed(3), gripMaxY: +grip.max.y.toFixed(3),
      armIntersectCount: inter, armIntersectNames: names.slice(0, 8),
      rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] };
  }, PX, PY, PZ, TX, TY, TZ, T);
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: OUT, clip: { x: info.rect[0], y: info.rect[1], width: info.rect[2], height: info.rect[3] } });
  console.log(JSON.stringify(info));
  await b.close(); server.close();
})();
