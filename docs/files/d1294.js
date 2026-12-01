/** 第 140 轮：seg8→seg9 交接处盒子 2.29 mm 跳变的来源（三个分量各多少） */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9688;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d);
  });
});

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 700, height: 600, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, arm = v.unloadArm;
    const f = (n) => +n.toFixed(4);
    const P = (o) => [f(o.x), f(o.y), f(o.z)];
    fa.trigger();
    const rec = [];
    let n = 0, prev = null;
    while (n++ < 40000) {
      const st = fa.state() || {};
      const local = st.local || 0;
      if (fa.stage === 8 && fa.seg === 8 && local > 0.995) {
        const bb = new T.Box3().setFromObject(arm.meshes.pla);
        const c = bb.getCenter(new T.Vector3());
        rec.push({ at: 'seg8末', held: fa.held9, box: P(fa.box.position), rotY: f(fa.box.rotation.y),
                   platC: [f(c.x), f(c.z)], platMinY: f(bb.min.y), jaw: arm.jawParts.map(q => f(q.m.position.z)),
                   cyl: arm.cylPos !== undefined ? f(arm.cylPos) : null });
      }
      if (fa.stage === 8 && fa.seg === 9 && local > 0.02 && !rec.some(r => r.at === 'seg9初')) {
        rec.push({ at: 'seg9初', held: fa.held9, box: P(fa.box.position), rotY: f(fa.box.rotation.y),
                   jaw: arm.jawParts.map(q => f(q.m.position.z)) });
      }
      if (rec.length >= 2) break;
      fa.update(1 / 60);
      if (!fa.active) break;
    }
    const S9 = fa.constructor.S9 || null;
    return { rec, drop: S9 ? { x: S9.drop.x, y: S9.drop.y, z: S9.drop.z } : 'n/a' };
  });
  const r = out.rec;
  console.log(JSON.stringify(out, null, 1));
  if (r.length === 2) {
    const d = [r[1].box[0] - r[0].box[0], r[1].box[1] - r[0].box[1], r[1].box[2] - r[0].box[2]];
    console.log('跳变 dx/dy/dz =', d.map(x => +x.toFixed(4)), '模长', +Math.hypot(...d).toFixed(4));
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
