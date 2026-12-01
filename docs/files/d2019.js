/**
 * 第 136 轮：新盒位下的「流程二取盖 / 流程六放散热器 / 流程七扣盖 / 流程八夹盒」四个关键时刻，
 * 逐点推进到段边界截图并记录位置 —— 确认盒位一挪，后续四段仍然对得上。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9583;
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

/* [文件名, 目标阶段(0基), 目标段号, 说明] */
const MARKS = [
  ['m_f1_placed.png', 0, 14, '流程一·盒子落位后松爪前'],
  ['m_f2_lid_up.png', 1, 7, '流程二·吸盘吸起盒盖'],
  ['m_f6_heat_in.png', 5, 26, '流程六·散热器落入盒中'],
  ['m_f7_capped.png', 6, 11, '流程七·盒盖扣在盒口'],
  ['m_f8_clamped.png', 7, 8, '流程八·夹爪夹住盒子提起'],
];

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1400, height: 900, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  await pg.evaluate(() => {
    const v = window.__twin;
    v.flowAction.trigger();
    const cv = document.querySelector('canvas');
    document.querySelectorAll('body *').forEach(e => {
      if (e === cv || e.contains(cv)) return;
      e.style.visibility = 'hidden';
    });
    v.toggleLabels && v.toggleLabels(false);
    v.controls.minDistance = 0.03;
    v.controls.maxDistance = 60;
    // 机位：从基座侧斜看固定台
    v.camera.up.set(0, 1, 0);
    v.camera.position.set(0.4050 + 0.34, 2.30, 0.3180 + 0.42);
    v.controls.target.set(0.4050, 2.09, 0.2900);
    v.camera.lookAt(new window.__THREE.Vector3(0.4050, 2.09, 0.2900));
    v.controls.update();
    window.__marks = [];
  });

  for (const [name, st, sg, note] of MARKS) {
    const info = await pg.evaluate((st, sg) => {
      const v = window.__twin, T = window.__THREE, a = v.flowAction;
      let n = 0;
      while (n < 40000 && !(a.stage === st && a.seg >= sg)) { a.update(1 / 60); n++; }
      const p = o => o ? [o.position.x, o.position.y, o.position.z].map(q => +q.toFixed(4)) : null;
      return {
        frames: n, stage: a.stage, seg: a.seg,
        box: p(a.box), lid: p(a.lid), heat: p(a.heat),
        held: [a.held, a.heldLid, a.heldHeat, a.heldBox8],
      };
    }, st, sg);
    await new Promise(r => setTimeout(r, 420));
    await pg.screenshot({ path: path.join(OUT, name) });
    console.log(name, note, JSON.stringify(info));
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
