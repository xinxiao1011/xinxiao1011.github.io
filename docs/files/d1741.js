/** 第 140 轮：把 3D 画布撑满窗口再拍（原来 stage 只有 206×580，构图一直很怪） */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9684;
const W = 760, H = 760;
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
  await pg.setViewport({ width: W, height: H, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3200));

  await pg.evaluate((W, H) => {
    const v = window.__twin;
    v.flowAction.trigger();
    v._autoFrame = false;
    /* 画布撑满整个窗口：改 stage 尺寸，ResizeObserver 会自己重设 aspect 与 buffer */
    const st = v.stage;
    st.style.position = 'fixed'; st.style.left = '0px'; st.style.top = '0px';
    st.style.width = W + 'px'; st.style.height = H + 'px'; st.style.zIndex = '9999';
    document.querySelectorAll('body *').forEach(e => { if (e === st || e.contains(st) || st.contains(e)) return; e.style.visibility = 'hidden'; });
    v.toggleLabels && v.toggleLabels(false);
    v.controls.minDistance = 0.01; v.controls.maxDistance = 60;
    if (v._fit) v._fit();
  }, W, H);
  await new Promise(r => setTimeout(r, 700));
  const clip = await pg.evaluate(() => {
    const r = window.__twin.renderer.domElement.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height), aspect: +(window.__twin.camera.aspect).toFixed(3) };
  });
  console.log('clip', JSON.stringify(clip));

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

  /* onlyGrip: true=只留两片爪+盒子；false=整场景 */
  const shoot = async (name, onlyGrip) => {
    await pg.evaluate((onlyGrip) => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction, arm = v.unloadArm;
      const p = fa.box.position.clone();
      const keep = new Set();
      if (onlyGrip) {
        arm.jawParts.forEach(q => keep.add(q.m));
        fa.box.traverse(o => { if (o.isMesh) keep.add(o); });
      }
      v.scene.traverse(o => { if (!o.isMesh) return; o.visible = onlyGrip ? keep.has(o) : true; });
      v.camera.up.set(0, 1, 0);
      v.camera.position.set(p.x - 0.030, p.y + 0.098, p.z + 0.318);
      v.controls.target.set(p.x, p.y + 0.002, p.z);
      v.camera.lookAt(new T.Vector3(p.x, p.y + 0.002, p.z));
      v.controls.update(); v.camera.updateMatrixWorld(true);
      if (v._fit) v._fit();
      v.camera.position.set(p.x - 0.030, p.y + 0.098, p.z + 0.318);
      v.controls.target.set(p.x, p.y + 0.002, p.z);
      v.camera.lookAt(new T.Vector3(p.x, p.y + 0.002, p.z));
    }, onlyGrip);
    await new Promise(r => setTimeout(r, 340));
    await pg.screenshot({ path: path.join(ROOT, OUT, name), clip });
  };

  await goTo(4, 0.90); await shoot('v1_open.png', false);
  await goTo(5, 0.96); await shoot('v2_clamp.png', false);
  await goTo(6, 0.96); await shoot('v3_lift.png', false);
  await goTo(8, 0.92); await shoot('v4_belt2.png', false);
  await goTo(9, 0.96); await shoot('v5_release.png', false);

  await goTo(4, 0.90); await shoot('w1_open.png', true);
  await goTo(5, 0.96); await shoot('w2_clamp.png', true);
  await goTo(6, 0.96); await shoot('w3_lift.png', true);
  await goTo(9, 0.96); await shoot('w5_release.png', true);

  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
