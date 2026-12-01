// 流程八：绕盒心多方位取景（先做视线遮挡探测，再出图；隐藏 HMI 面板与标签）
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = path.join(ROOT, '_checks');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => server.listen(9319, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 1000 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9319/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  // 隐藏 UI 面板/标签，只看模型
  await pg.evaluate(() => {
    document.querySelectorAll('.overlay,.panel,.sidebar,.hmi,#hud,.topbar,.statusbar,.dock,.toolbar').forEach(e => e.style.display = 'none');
    window.__twin.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; });
  });

  const seek = async (seg, local) => {
    const st = await pg.evaluate((sg, lc) => {
      const v = window.__twin, fa = v.flowAction;
      fa.reset(); fa.trigger();
      let g = 0;
      while (fa.active && g++ < 50000) {
        const s = fa.state();
        if (s.stage > 7) break;
        if (s.stage === 7 && (s.seg > sg || (s.seg === sg && s.local >= lc))) break;
        fa.update(0.02);
      }
      fa.active = false;
      const p = fa.box.position;
      return { seg: fa.seg, box: [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)], held: fa.heldBox8, grip: +fa.toolGrip.toFixed(2) };
    }, seg, local);
    await wait(250); return st;
  };

  // 视线遮挡探测：从 camPos 射向 boxCenter，返回首个命中物体名与距离
  const probeRay = async (camPos, tgt) => pg.evaluate((p, t) => {
    const THREE = window.__THREE, v = window.__twin;
    const from = new THREE.Vector3(p[0], p[1], p[2]), to = new THREE.Vector3(t[0], t[1], t[2]);
    const dir = to.clone().sub(from); const len = dir.length(); dir.normalize();
    // 目标就是盒子本身，射线必然先打到盒/盖/爪外表面 → 这三者自身要排除，
    // 否则永远"不通"，得到的是假遮挡（命中点距盒心仅 ~0.056 m 即盒壁）
    const fa = v.flowAction;
    const own = new Set();
    [fa.box, fa.lid, fa.tool].forEach(r => { if (r) r.traverse(o => own.add(o)); });
    const rc = new THREE.Raycaster(from, dir, 0.001, len - 0.02);
    const hits = rc.intersectObjects(v.scene.children, true).filter(h => {
      const o = h.object;
      if (own.has(o)) return false;
      if (!o.visible) return false;
      let n = o; while (n) { if (!n.visible) return false; n = n.parent; }
      const m = o.material;
      if (m && (m.transparent && m.opacity < 0.25)) return false;
      if (o.isCSS2DObject || o.isLine || o.isPoints || o.isSprite) return false;
      return true;
    });
    if (!hits.length) return { clear: true };
    return { clear: false, name: hits[0].object.name || '(无名)', d: +hits[0].distance.toFixed(3), total: +len.toFixed(3) };
  }, camPos, tgt);

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(450);
  };
  const shot = async name => { await pg.screenshot({ path: path.join(OUT, name + '.png') }); console.log('  ' + name); };

  // ===== 夹紧瞬间 =====
  let st = await seek(6, 0.99);
  console.log('夹紧 ' + JSON.stringify(st));
  const T = [0.4165, 2.105, 0.1233];
  const cands = [
    ['frontZ', [0.4165, 2.36, 0.72]],
    ['backZ', [0.4165, 2.36, -0.47]],
    ['plusX', [1.05, 2.36, 0.1233]],
    ['minusX', [-0.22, 2.36, 0.1233]],
    ['top', [0.4165, 2.78, 0.34]],
    ['iso', [0.95, 2.50, 0.62]]
  ];
  for (const [nm, p] of cands) {
    const r = await probeRay(p, T);
    console.log('  probe ' + nm + ' -> ' + JSON.stringify(r));
  }
  for (const [nm, p] of cands) {
    const r = await probeRay(p, T);
    if (!r.clear) continue;
    await cam(p, T, 26);
    await shot('_f8o_clamp_' + nm);
  }

  // ===== 提起瞬间 =====
  st = await seek(7, 0.99);
  console.log('提起 ' + JSON.stringify(st));
  const T2 = [0.4165, 2.235, 0.1233];
  for (const [nm, p0] of cands) {
    const p = [p0[0], p0[1] + 0.13, p0[2]];
    const r = await probeRay(p, T2);
    if (!r.clear) continue;
    await cam(p, T2, 26);
    await shot('_f8o_lift_' + nm);
  }

  // ===== 落位瞬间 =====
  st = await seek(11, 0.99);
  console.log('落位 ' + JSON.stringify(st));
  const T3 = [0.961, 2.10, 0.76];
  const c3 = [
    ['frontZ', [0.961, 2.36, 1.36]],
    ['backZ', [0.961, 2.36, 0.16]],
    ['plusX', [1.60, 2.36, 0.76]],
    ['minusX', [0.32, 2.36, 0.76]],
    ['iso', [1.50, 2.50, 1.28]]
  ];
  for (const [nm, p] of c3) {
    const r = await probeRay(p, T3);
    if (!r.clear) { console.log('  skip ' + nm + ' ' + JSON.stringify(r)); continue; }
    await cam(p, T3, 26);
    await shot('_f8o_seat_' + nm);
  }

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
