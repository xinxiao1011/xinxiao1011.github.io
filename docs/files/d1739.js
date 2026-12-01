/** 第 140 轮：夹具动作统一取景（机位永远跟着盒子走，构图一致） */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9682;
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
  await pg.setViewport({ width: 900, height: 760, deviceScaleFactor: 2 });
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
    await new Promise(r => setTimeout(r, 100));
  };

  /* 机位 = 盒子中心 + 固定偏移，视角一致 */
  const shoot = async (name) => {
    await pg.evaluate(() => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction;
      const p = fa.box.position.clone();
      v.camera.up.set(0, 1, 0);
      v.camera.position.set(p.x - 0.255, p.y + 0.205, p.z - 0.335);
      v.controls.target.set(p.x, p.y + 0.02, p.z);
      v.camera.lookAt(new T.Vector3(p.x, p.y + 0.02, p.z));
      v.controls.update(); v.camera.updateMatrixWorld(true);
    });
    await new Promise(r => setTimeout(r, 330));
    await pg.screenshot({ path: path.join(ROOT, OUT, name) });
  };

  await goTo(4, 0.9); await shoot('u1_open.png');
  await goTo(5, 0.96); await shoot('u2_clamp.png');
  await goTo(6, 0.96); await shoot('u3_lift.png');
  await goTo(8, 0.92); await shoot('u4_belt2.png');
  await goTo(9, 0.96); await shoot('u5_release.png');
  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
