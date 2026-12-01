/** 第 140 轮：夹具动作五态近景（一趟走完，每帧真冻结，全场景 + 纯夹具两种） */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9687;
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

  await pg.evaluate((W, H) => {
    const v = window.__twin;
    const cv = v.renderer.domElement;
    v.flowAction.trigger();
    v._autoFrame = false;
    v.renderer.setSize(W, H, false);
    cv.style.position = 'fixed'; cv.style.left = '0px'; cv.style.top = '0px';
    cv.style.width = W + 'px'; cv.style.height = H + 'px'; cv.style.zIndex = '9999';
    v.camera.aspect = W / H; v.camera.updateProjectionMatrix();
    const chain = new Set(); let e = cv; while (e) { chain.add(e); e = e.parentElement; }
    document.querySelectorAll('body *').forEach(x => { if (!chain.has(x)) x.style.visibility = 'hidden'; });
    v.toggleLabels && v.toggleLabels(false);
    v.controls.minDistance = 0.01; v.controls.maxDistance = 60;
    /* 冻结/解冻工艺流程（渲染循环还在跑，mixer 照常） */
    const fa = v.flowAction;
    fa.__raw = fa.update.bind(fa);
    fa.__frozen = false;
    fa.update = (dt) => { if (!fa.__frozen) fa.__raw(dt); };
    window.__freeze = (on) => { fa.__frozen = !!on; };
  }, W, H);
  await new Promise(r => setTimeout(r, 500));

  const goTo = async (seg, lo) => {
    await pg.evaluate((seg, lo) => {
      window.__freeze(false);
      const fa = window.__twin.flowAction;
      let n = 0;
      while (n++ < 40000) {
        if (fa.stage === 8 && fa.seg === seg && (fa.state().local || 0) >= lo) return;
        fa.__raw(1 / 60);
        if (!fa.active) return;
      }
    }, seg, lo);
    await pg.evaluate(() => window.__freeze(true));
  };

  const MESHES = [];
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
      const el = 12 * Math.PI / 180;
      v.camera.up.set(0, 1, 0);
      v.controls.target.copy(wp);
      v.camera.position.set(wp.x, wp.y + Math.sin(el) * dist, wp.z + Math.cos(el) * dist);
      v.camera.lookAt(wp);
      v.controls.update();
      v.camera.updateMatrixWorld(true);
      return {
        seg: fa.seg, local: +(fa.state().local || 0).toFixed(3),
        box: wp.toArray().map(n => +n.toFixed(3)),
        jaw: arm.jawParts.map(q => +q.m.position.z.toFixed(3))
      };
    }, onlyGrip, dist);
    await new Promise(r => setTimeout(r, 260));
    await pg.screenshot({ path: path.join(ROOT, OUT, name) });
    console.log(name, JSON.stringify(info));
  };

  const plan = [
    ['1_open', 4, 0.90],
    ['2_clamp', 5, 0.97],
    ['3_lift', 6, 0.97],
    ['4_belt2', 8, 0.92],
    ['5_release', 9, 0.97],
  ];
  for (const [tag, seg, lo] of plan) {
    await goTo(seg, lo);
    await shoot(`v${tag}.png`, false, 0.62);
    await shoot(`w${tag}.png`, true, 0.40);
  }
  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
