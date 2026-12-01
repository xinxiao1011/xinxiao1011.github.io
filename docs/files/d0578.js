/** 第 140 轮：定位「相机为什么这么近」——打印世界坐标与真实盒尺寸 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9685;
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
  await pg.setViewport({ width: 760, height: 760, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, arm = v.unloadArm;
    fa.trigger();
    for (let i = 0; i < 40000; i++) {
      fa.update(1 / 60);
      if (fa.stage === 8 && fa.seg === 4 && (fa.state().local || 0) > 0.9) break;
    }
    const wp = new T.Vector3(); fa.box.getWorldPosition(wp);
    const bb = new T.Box3().setFromObject(fa.box);
    const jb = new T.Box3().setFromObject(arm.jawParts[0].m);
    const jb2 = new T.Box3().setFromObject(arm.jawParts[1].m);
    const f = (o) => ({ min: [o.min.x, o.min.y, o.min.z].map(n => +n.toFixed(3)), max: [o.max.x, o.max.y, o.max.z].map(n => +n.toFixed(3)) });
    /* stage 层级：看 HUD 是否在 stage 内 */
    const cv = v.renderer.domElement;
    const parents = [];
    let e = cv; while (e && e !== document.body) { parents.push((e.id || e.className || e.tagName) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height)); e = e.parentElement; }
    return {
      boxLocal: fa.box.position.toArray().map(n => +n.toFixed(3)),
      boxWorld: wp.toArray().map(n => +n.toFixed(3)),
      boxBB: f(bb),
      jaw0: f(jb), jaw1: f(jb2),
      cam: v.camera.position.toArray().map(n => +n.toFixed(3)),
      tgt: v.controls.target.toArray().map(n => +n.toFixed(3)),
      fov: v.camera.fov, aspect: +v.camera.aspect.toFixed(3),
      stageChain: parents,
      stageKids: Array.from(v.stage.children).map(c => (c.tagName + '.' + (c.className || c.id || ''))).slice(0, 12)
    };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
