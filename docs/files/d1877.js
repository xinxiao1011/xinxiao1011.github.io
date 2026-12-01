// 正确隔离单个零件：隐藏所有 BATCH 大 mesh + 其他原始 mesh，只显示目标件。
// 关键：合批后原始 mesh 都被 visible=false，几何还在；这里把 BATCH 全隐藏、
// 目标原始 mesh 重新显示，就能看到该件的真实几何。
// node solo2.js NAME TAG [AZ] [EL]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const NAME = process.argv[2], TAG = process.argv[3] || 'solo2';
const AZ = parseFloat(process.argv[4] || '0.6'), EL = parseFloat(process.argv[5] || '0.35');
(async () => {
  await new Promise(r => server.listen(9178, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 800 });
  await pg.goto('http://127.0.0.1:9178/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => window.__twin.toggleLabels(false));
  await new Promise(r => setTimeout(r, 400));
  const info = await pg.evaluate((NAME) => {
    const v = window.__twin;
    const tgt = v.root.getObjectByName(NAME);
    if (!tgt) return null;
    // 隐藏所有 BATCH 与其它 mesh，只留目标
    v.root.traverse(o => { if (o.isMesh) o.visible = false; });
    tgt.visible = true;
    tgt.castShadow = true; tgt.receiveShadow = true;
    // 目标父链都要可见
    let p = tgt.parent; while (p) { p.visible = true; p = p.parent; }
    // 网格/地板可关
    if (v.grid) v.grid.visible = false;
    const xf = (m, p) => { const q = m.elements; return [q[0]*p[0]+q[4]*p[1]+q[8]*p[2]+q[12], q[1]*p[0]+q[5]*p[1]+q[9]*p[2]+q[13], q[2]*p[0]+q[6]*p[1]+q[10]*p[2]+q[14]]; };
    const bb = tgt.geometry.boundingBox || (tgt.geometry.computeBoundingBox(), tgt.geometry.boundingBox);
    const pts = []; for (let i = 0; i < 8; i++) pts.push(xf(tgt.matrixWorld, [(i&1)?bb.max.x:bb.min.x,(i&2)?bb.max.y:bb.min.y,(i&4)?bb.max.z:bb.min.z]));
    const mn = [0,1,2].map(a => Math.min(...pts.map(p => p[a]))), mx = [0,1,2].map(a => Math.max(...pts.map(p => p[a])));
    return { mn, mx, size: [mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]] };
  }, NAME);
  if (!info) { console.log('not found', NAME); process.exit(1); }
  const c = [(info.mn[0]+info.mx[0])/2, (info.mn[1]+info.mx[1])/2, (info.mn[2]+info.mx[2])/2];
  const L = Math.max(info.size[0], info.size[1], info.size[2]);
  const D = L * 1.5 + 0.4;
  const pos = [c[0] + Math.sin(AZ) * D * Math.cos(EL), c[1] + Math.sin(EL) * D, c[2] + Math.cos(AZ) * D * Math.cos(EL)];
  await pg.evaluate((p, t) => { const v = window.__twin; v.camera.position.set(p[0], p[1], p[2]); v.controls.target.set(t[0], t[1], t[2]); v.controls.update(); v.camera.updateMatrixWorld(true); }, pos, c);
  await new Promise(r => setTimeout(r, 500));
  const clip = await pg.evaluate(() => { const r = window.__twin.renderer.domElement.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; });
  await pg.screenshot({ path: '_checks/' + TAG + '.png', clip: { x: clip[0], y: clip[1], width: clip[2], height: clip[3] } });
  console.log('ok', NAME, 'world=', info.size.map(x => Math.round(x * 1000)).join('x'), 'mm');
  await b.close(); server.close();
})();
