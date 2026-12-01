// 隔离 + 涂红单个件（正确处理合批：隐藏所有 BATCH，重显目标原始件），多角度拍
// node iso_mark.js NAME TAG
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
const NAME = process.argv[2], TAG = process.argv[3] || 'iso';
(async () => {
  await new Promise(r => server.listen(9173, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 760 });
  await pg.goto('http://127.0.0.1:9173/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => window.__twin.toggleLabels(false));
  await new Promise(r => setTimeout(r, 500));
  const info = await pg.evaluate((NAME) => {
    const v = window.__twin;
    const tgt = v.root.getObjectByName(NAME);
    if (!tgt) return null;
    // 隐藏所有 mesh（含 BATCH）
    v.root.traverse(o => { if (o.isMesh) o.visible = false; });
    // 只显示目标
    tgt.visible = true;
    let p = tgt.parent; while (p) { p.visible = true; p = p.parent; }
    if (v.grid) v.grid.visible = false;
    // 涂红
    const m = tgt.material.clone();
    m.color = new m.color.constructor(0xff3b30);
    m.emissive = new m.color.constructor(0x551010);
    tgt.material = m;
    const xf = (mm, q) => { const e = mm.elements; return [e[0]*q[0]+e[4]*q[1]+e[8]*q[2]+e[12], e[1]*q[0]+e[5]*q[1]+e[9]*q[2]+e[13], e[2]*q[0]+e[6]*q[1]+e[10]*q[2]+e[14]]; };
    const bb = tgt.geometry.boundingBox || (tgt.geometry.computeBoundingBox(), tgt.geometry.boundingBox);
    const pts = []; for (let i = 0; i < 8; i++) pts.push(xf(tgt.matrixWorld, [(i&1)?bb.max.x:bb.min.x,(i&2)?bb.max.y:bb.min.y,(i&4)?bb.max.z:bb.min.z]));
    const mn = [0,1,2].map(a => Math.min(...pts.map(p => p[a]))), mx = [0,1,2].map(a => Math.max(...pts.map(p => p[a])));
    return { mn, mx, size: [mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]] };
  }, NAME);
  if (!info) { console.log('not found', NAME); process.exit(1); }
  const c = [(info.mn[0]+info.mx[0])/2, (info.mn[1]+info.mx[1])/2, (info.mn[2]+info.mx[2])/2];
  const L = Math.max(...info.size);
  const clip = await pg.evaluate(() => { const r = window.__twin.renderer.domElement.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; });
  const shots = [
    ['a', [c[0]-L*1.2, c[1]+L*0.7, c[2]+L*1.2]],  // 正面斜上
    ['b', [c[0], c[1]+L*1.5, c[2]+L*0.05]],         // 正俯
    ['c', [c[0]+L*1.2, c[1]+L*0.7, c[2]-L*1.2]],  // 背面斜上
    ['d', [c[0]-L*1.2, c[1]+L*0.3, c[2]+L*1.2]],  // 正面平视
  ];
  for (const [nm, pos] of shots) {
    await pg.evaluate((p, t) => { const v = window.__twin; v.camera.position.set(p[0], p[1], p[2]); v.controls.target.set(t[0], t[1], t[2]); v.controls.update(); v.camera.updateMatrixWorld(true); }, pos, c);
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: `_checks/${TAG}_${nm}.png`, clip: { x: clip[0], y: clip[1], width: clip[2], height: clip[3] } });
  }
  console.log('ok', NAME, 'size=', info.size.map(x => Math.round(x*1000)).join('x'), 'mm');
  await b.close(); server.close();
})();
