/** 第 140 轮：夹具动作「一目了然」近景（同一构图，机位跟盒子走 + 只截 canvas） */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9683;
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
  await pg.setViewport({ width: 760, height: 760, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3200));

  const clip = await pg.evaluate(() => {
    const v = window.__twin;
    v.flowAction.trigger();
    const cv = document.querySelector('canvas');
    document.querySelectorAll('body *').forEach(e => { if (e === cv || e.contains(cv)) return; e.style.visibility = 'hidden'; });
    v.toggleLabels && v.toggleLabels(false);
    v.controls.minDistance = 0.01; v.controls.maxDistance = 60;
    const r = cv.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
  });
  console.log('canvas clip', JSON.stringify(clip));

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
    await new Promise(r => setTimeout(r, 90));
  };

  /* 机位：盒子中心 + 固定偏移。爪子沿世界 x 开合 → 从 +z 侧看过去，两片爪分列盒子左右 */
  const shoot = async (name, onlyGrip) => {
    await pg.evaluate((onlyGrip) => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction, arm = v.unloadArm;
      const p = fa.box.position.clone();
      if (onlyGrip !== null) {
        const keep = new Set();
        arm.jawParts.forEach(q => keep.add(q.m));
        fa.box.traverse(o => { if (o.isMesh) keep.add(o); });
        v.scene.traverse(o => { if (!o.isMesh) return; o.visible = onlyGrip ? keep.has(o) : true; });
      }
      v.camera.up.set(0, 1, 0);
      v.camera.position.set(p.x - 0.035, p.y + 0.105, p.z + 0.325);
      v.controls.target.set(p.x, p.y + 0.005, p.z);
      v.camera.lookAt(new T.Vector3(p.x, p.y + 0.005, p.z));
      v.controls.update(); v.camera.updateMatrixWorld(true);
    }, onlyGrip === undefined ? null : onlyGrip);
    await new Promise(r => setTimeout(r, 320));
    await pg.screenshot({ path: path.join(ROOT, OUT, name), clip });
  };

  /* 全场景版（看得出是机械手在传送带上抓盒子） */
  await goTo(4, 0.90); await shoot('v1_open.png');
  await goTo(5, 0.96); await shoot('v2_clamp.png');
  await goTo(6, 0.96); await shoot('v3_lift.png');
  await goTo(8, 0.92); await shoot('v4_belt2.png');
  await goTo(9, 0.96); await shoot('v5_release.png');

  /* 只留爪子 + 盒子（看清贴合/缝隙） */
  await goTo(4, 0.90); await shoot('w1_open.png', true);
  await goTo(5, 0.96); await shoot('w2_clamp.png', true);
  await goTo(6, 0.96); await shoot('w3_lift.png', true);
  await goTo(9, 0.96); await shoot('w5_release.png', true);

  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
