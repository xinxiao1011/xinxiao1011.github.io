/** 第 140 轮：干净近景（直接改 renderer 尺寸 + 关掉全部 DOM 叠层，不碰 stage 布局） */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9686;
const W = 820, H = 760;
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

  /* 画布铺满窗口：只改 canvas 的 CSS 与 buffer，不动 stage 布局（避免 ResizeObserver 把视角重置） */
  const base = await pg.evaluate((W, H) => {
    const v = window.__twin;
    const cv = v.renderer.domElement;
    v.flowAction.trigger();
    v._autoFrame = false;
    v.renderer.setSize(W, H, false);
    cv.style.position = 'fixed'; cv.style.left = '0px'; cv.style.top = '0px';
    cv.style.width = W + 'px'; cv.style.height = H + 'px'; cv.style.zIndex = '9999';
    v.camera.aspect = W / H; v.camera.updateProjectionMatrix();
    /* 只留画布：stage 里除 canvas 外全部隐掉；画布祖先链一律不动 */
    const chain = new Set(); let e = cv; while (e) { chain.add(e); e = e.parentElement; }
    document.querySelectorAll('body *').forEach(x => { if (!chain.has(x)) x.style.visibility = 'hidden'; });
    v.toggleLabels && v.toggleLabels(false);
    v.controls.minDistance = 0.01; v.controls.maxDistance = 60;
    return { cvW: cv.width, cvH: cv.height };
  }, W, H);
  console.log('base', JSON.stringify(base));
  await new Promise(r => setTimeout(r, 500));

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

  /* dist: 相机到盒心的距离；up: 抬一点俯角看进去 */
  const shoot = async (name, onlyGrip, dist) => {
    const info = await pg.evaluate((onlyGrip, dist) => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction, arm = v.unloadArm;
      const wp = new T.Vector3(); fa.box.getWorldPosition(wp);
      const keep = new Set();
      if (onlyGrip) {
        arm.jawParts.forEach(q => keep.add(q.m));
        fa.box.traverse(o => { if (o.isMesh) keep.add(o); });
      }
      v.scene.traverse(o => { if (!o.isMesh) return; o.visible = onlyGrip ? keep.has(o) : true; });
      /* 从 +z 侧、抬 12° 俯角看：两片爪分列盒子左右 */
      const el = 12 * Math.PI / 180;
      v.camera.up.set(0, 1, 0);
      v.camera.position.set(wp.x, wp.y + Math.sin(el) * dist, wp.z + Math.cos(el) * dist);
      v.controls.target.set(wp.x, wp.y, wp.z);
      v.camera.lookAt(new T.Vector3(wp.x, wp.y, wp.z));
      v.controls.update();
      v.camera.updateMatrixWorld(true);
      return {
        cam: v.camera.position.toArray().map(n => +n.toFixed(3)),
        dist: +v.camera.position.distanceTo(wp).toFixed(3),
        box: wp.toArray().map(n => +n.toFixed(3)),
        seg: fa.seg, local: +(fa.state().local || 0).toFixed(3),
        jaw: arm.jawParts.map(q => +q.m.position.z.toFixed(3)),
        visible: v.scene.children.filter(c => c.visible).length
      };
    }, onlyGrip, dist);
    await new Promise(r => setTimeout(r, 330));
    /* 渲染循环可能又跑了一次 update，再校正一遍 */
    await pg.evaluate(() => {
      const v = window.__twin, fa = v.flowAction, T = window.__THREE;
      const wp = new T.Vector3(); fa.box.getWorldPosition(wp);
      const d = v.camera.position.distanceTo(v.controls.target);
      const dir = v.camera.position.clone().sub(v.controls.target).normalize();
      v.controls.target.copy(wp);
      v.camera.position.copy(wp).addScaledVector(dir, d);
      v.camera.lookAt(wp);
    });
    await new Promise(r => setTimeout(r, 120));
    await pg.screenshot({ path: path.join(ROOT, OUT, name) });
    console.log(name, JSON.stringify(info));
  };

  await goTo(4, 0.90); await shoot('v1_open.png', false, 0.62);
  await goTo(5, 0.96); await shoot('v2_clamp.png', false, 0.62);
  await goTo(6, 0.96); await shoot('v3_lift.png', false, 0.62);
  await goTo(8, 0.92); await shoot('v4_belt2.png', false, 0.62);
  await goTo(9, 0.96); await shoot('v5_release.png', false, 0.62);

  await goTo(4, 0.90); await shoot('w1_open.png', true, 0.40);
  await goTo(5, 0.96); await shoot('w2_clamp.png', true, 0.40);
  await goTo(6, 0.96); await shoot('w3_lift.png', true, 0.40);
  await goTo(9, 0.96); await shoot('w5_release.png', true, 0.40);

  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
