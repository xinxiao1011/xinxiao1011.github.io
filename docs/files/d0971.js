// 在固定视角下从若干屏幕点发射线，报告命中的对象（用于认件）
// node pickat2.js x1,y1 x2,y2 ...
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const PTS = process.argv.slice(2).map(t => t.split(',').map(Number));
const W = 860, H = 900;
const AZ = Number(process.env.AZ ?? 0.0), EL = Number(process.env.EL ?? 0.06), D = Number(process.env.D ?? 2.05);
const TY = Number(process.env.TY ?? -0.10);
const KEEP_SRC = process.env.KEEP || '^IRB_|补_夹爪';
(async () => {
  await new Promise(r => server.listen(9172, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9172/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate((PTS, W, H, AZ, EL, D, TY, KEEP_SRC) => {
    const v = window.__twin, T = window.__THREE;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    const c = v.renderer.domElement;
    c.style.position = 'fixed'; c.style.left = '0'; c.style.top = '0';
    c.style.width = W + 'px'; c.style.height = H + 'px'; c.style.zIndex = '99999';
    v.renderer.setSize(W, H, false); v.camera.aspect = W / H; v.camera.updateProjectionMatrix();
    const keep = new RegExp(KEEP_SRC);
    v.scene.traverse(o => { if (o.isMesh && !keep.test(o.name || '')) o.visible = false; });

    const j1 = v.root.getObjectByName('RIG_J1');
    const e = j1.matrixWorld.elements, s = Math.hypot(e[0], e[1], e[2]);
    const G = { x: e[12], z: e[14], top: e[13] + 0.238 * s };
    v.camera.position.set(G.x + Math.sin(AZ) * D * Math.cos(EL), G.top + 0.30 + Math.sin(EL) * D, G.z + Math.cos(AZ) * D * Math.cos(EL));
    v.controls.target.set(G.x, G.top + TY, G.z);
    v.camera.updateProjectionMatrix(); v.controls.update(); v.camera.updateMatrixWorld(true);

    const ray = new T.Raycaster();
    const res = [];
    const vis = v.meshes.filter(m => m.visible);
    for (const [px, py] of PTS) {
      ray.setFromCamera(new T.Vector2(px / W * 2 - 1, -(py / H * 2 - 1)), v.camera);
      const hits = ray.intersectObjects(vis, false).slice(0, 4);
      res.push(`(${px},${py}) → ` + (hits.length ? hits.map(h => `${h.object.name}@${h.distance.toFixed(2)} p=(${h.point.x.toFixed(2)},${h.point.y.toFixed(2)},${h.point.z.toFixed(2)})`).join(' | ') : 'MISS'));
    }
    return res.join('\n');
  }, PTS, W, H, AZ, EL, D, TY, KEEP_SRC);
  console.log(out);
  await b.close(); server.close();
})();
