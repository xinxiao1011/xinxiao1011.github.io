/** 第 140 轮：流程九夹取动作的近景（开爪 / 夹紧 / 提起 / 放件 / 张开） */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9675;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d);
  });
});
const OUT = 'tools/qa/_scratch/round140';

(async () => {
  fs.mkdirSync(path.join(ROOT, OUT), { recursive: true });
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1000, height: 760, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3200));

  await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    fa.trigger();
    const cv = document.querySelector('canvas');
    document.querySelectorAll('body *').forEach(e => { if (e === cv || e.contains(cv)) return; e.style.visibility = 'hidden'; });
    v.toggleLabels && v.toggleLabels(false);
    v.controls.minDistance = 0.02; v.controls.maxDistance = 60;
  });

  // 推进到指定 (seg, local)
  const goTo = async (seg, lo) => {
    await pg.evaluate((seg, lo) => {
      const fa = window.__twin.flowAction;
      let n = 0;
      while (n++ < 40000) {
        if (fa.stage === 8 && fa.seg === seg && (fa.state().local || 0) >= lo) return;
        fa.update(1 / 60);
        if (!fa.active) return;
      }
    }, seg, lo);
    await new Promise(r => setTimeout(r, 120));
  };

  const shoot = async (name, cam, tgt) => {
    await pg.evaluate((cam, tgt) => {
      const v = window.__twin, T = window.__THREE;
      v.camera.up.set(0, 1, 0);
      v.camera.position.set(cam[0], cam[1], cam[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(new T.Vector3(tgt[0], tgt[1], tgt[2]));
      v.controls.update(); v.camera.updateMatrixWorld(true);
    }, cam, tgt);
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: path.join(ROOT, OUT, name) });
  };

  const C = [0.916, 2.075, 1.5135];
  const camA = [C[0] - 0.24, C[1] + 0.20, C[2] - 0.34];   // 左前上
  const tgtA = [C[0] + 0.02, C[1] + 0.03, C[2] + 0.02];
  const camB = [C[0] + 0.30, C[1] + 0.10, C[2] - 0.34];   // 右前平视

  await goTo(4, 0.9); await shoot('p1_open.png', camA, tgtA);
  await shoot('p1_open_b.png', camB, tgtA);
  await goTo(5, 0.95); await shoot('p2_clamp.png', camA, tgtA);
  await shoot('p2_clamp_b.png', camB, tgtA);
  await goTo(6, 0.95); await shoot('p3_lift.png', camA, tgtA);
  /* 放件段：盒子已经挪到传送带二（S9.drop = 0.245 / 2.171），机位跟着走 */
  const D = [0.245, 2.075, 2.171];
  const camD = [D[0] + 0.02, D[1] + 0.22, D[2] - 0.40];
  const tgtD = [D[0], D[1] + 0.02, D[2]];
  await goTo(8, 0.9); await shoot('p4_at_belt2.png', camD, tgtD);
  await goTo(9, 0.95); await shoot('p5_release.png', camD, tgtD);
  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
