/**
 * 第 136 轮：跑完流程一到第 14 段（盒子落位）后，按**主界面实际状态**出图（不动任何姿态），
 * 并报告盒子的可见性（group 与各子件）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9556;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream',
};
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});
const OUT = 'tools/qa/_scratch/round136';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1500, height: 1000, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  const st = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    fa.trigger();
    let n = 0;
    while (n < 6000 && !(fa.stage === 0 && fa.seg >= 14)) { fa.update(1 / 60); n++; }
    document.querySelectorAll('header, footer, .hud, .panel, .toolbar, .rail, #hud, #side, #tip, .hover-tip')
      .forEach(e => { e.style.visibility = 'hidden'; });
    v.toggleLabels && v.toggleLabels(false);
    const kids = [];
    fa.box.traverse(t => { kids.push({ n: t.name || t.type, vis: t.visible }); });
    const bb = new T.Box3().setFromObject(fa.box);
    // 相机：主视角方向，但拉近到固定台
    const C = new T.Vector3(0.4159, 2.05, 0.1220);
    const dir = new T.Vector3(0.54, 0.42, 0.68).normalize();
    v.camera.position.copy(C).addScaledVector(dir, 0.75);
    v.camera.up.set(0, 1, 0);
    v.controls.target.copy(C);
    v.camera.lookAt(C);
    v.controls.update();
    v.camera.updateMatrixWorld(true);
    return { frames: n, seg: fa.seg, boxVisible: fa.box.visible, kids, bb: [bb.min.toArray().map(x => +x.toFixed(3)), bb.max.toArray().map(x => +x.toFixed(3))] };
  });
  console.log(JSON.stringify(st, null, 1));
  await new Promise(r => setTimeout(r, 800));
  await pg.screenshot({ path: path.join(OUT, 'final_state.png') });
  console.log('saved final_state.png');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
