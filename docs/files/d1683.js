/**
 * 第 136 轮：四个候选落点对照表（同一机位、同一姿态，只挪盒子）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9559;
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

const CAND = [
  { k: 'A', x: 0.4165, z: 0.1233, t: 'A 现状：台面正中' },
  { k: 'B', x: 0.4170, z: 0.3230, t: 'B 贴右后两个定位块（向 +z 挪 200 mm）' },
  { k: 'C', x: 0.3000, z: 0.1233, t: 'C 靠台面左侧（向 −x 挪 117 mm）' },
  { k: 'D', x: 0.5300, z: 0.0100, t: 'D 靠右前（x +113 / z −113 mm）' },
];

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    document.querySelectorAll('header, footer, .hud, .panel, .toolbar, .rail, #hud, #side, #tip, .hover-tip')
      .forEach(e => { e.style.visibility = 'hidden'; });
    v.toggleLabels && v.toggleLabels(false);
    fa.trigger();
    let n = 0;
    while (n < 6000 && !(fa.stage === 0 && fa.seg >= 14)) { fa.update(1 / 60); n++; }
    fa.box.visible = true;
  });

  const C = [0.4165, 2.10, 0.1600];
  const CAM = [C[0] + 0.30, C[1] + 0.42, C[2] + 0.34];
  await pg.evaluate((p, t) => {
    const v = window.__twin, T = window.__THREE;
    v.camera.position.set(p[0], p[1], p[2]);
    v.camera.up.set(0, 1, 0);
    v.controls.target.set(t[0], t[1], t[2]);
    v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
    v.controls.update();
    v.camera.updateMatrixWorld(true);
  }, CAM, C);
  await new Promise(r => setTimeout(r, 500));

  for (const c of CAND) {
    await pg.evaluate((x, z) => {
      const fa = window.__twin.flowAction;
      fa.box.position.set(x, 2.0100 + 0.0585, z);
    }, c.x, c.z);
    await new Promise(r => setTimeout(r, 420));
    await pg.screenshot({ path: path.join(OUT, 'cand_' + c.k + '.png') });
    console.log('saved cand_' + c.k);
  }
  await b.close(); srv.close();

  // 拼 2x2 对照表
  const b2 = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--no-sandbox'],
  });
  const p2 = await b2.newPage();
  const cells = CAND.map(c => {
    const b64 = fs.readFileSync(path.join(OUT, 'cand_' + c.k + '.png')).toString('base64');
    return `<div class="cell"><img src="data:image/png;base64,${b64}"><div class="cap">${c.t}</div></div>`;
  }).join('');
  await p2.setViewport({ width: 1280, height: 1120, deviceScaleFactor: 1 });
  await p2.setContent(`<html><body style="margin:0;background:#0b1220;font-family:'Microsoft YaHei'">
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px">${cells}</div>
    <style>.cell{position:relative}.cell img{width:100%;display:block;border-radius:6px}
    .cap{position:absolute;left:10px;top:8px;color:#7fe3ff;font-size:19px;font-weight:700;
    background:rgba(3,10,20,.72);padding:4px 10px;border-radius:4px}</style>
  </body></html>`, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 600));
  await p2.screenshot({ path: path.join(OUT, 'cand_sheet.png'), fullPage: true });
  console.log('saved cand_sheet.png');
  await b2.close();
})().catch(e => { console.error(e); process.exit(1); });
