// 第 103 轮：流程二「手臂最贴近三色灯」那一帧的间隙取证
// node tools/qa/_lamp103_gap.js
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
  await new Promise(r => server.listen(9328, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 850 });
  await pg.goto('http://127.0.0.1:9328/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(800);
  await pg.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '#app > *:not(#stage), #stage > *:not(canvas) { display:none !important; }';
    document.head.appendChild(st);
    const stage = document.getElementById('stage');
    if (stage) { stage.style.position = 'fixed'; stage.style.left = '0'; stage.style.top = '0'; stage.style.width = '1000px'; stage.style.height = '850px'; stage.style.zIndex = '1'; }
    const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
    try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    document.querySelectorAll('.label3d').forEach(e => { e.style.display = 'none'; });
  });

  const res = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction, THREE = window.__THREE;
    const LX = -0.6019, LZ = -2.0842, MM = 0.00238555;
    const RAD = (y) => (y >= 2.6521 && y <= 3.0290) ? 32 * MM
      : (y >= 1.7500 && y <= 2.6568) ? 10 * MM
        : (y >= 1.7000 && y <= 1.7600) ? 41 * MM : 0;
    const arm = [];
    v.root.traverse(o => { if (o.isMesh && o.visible && v.armParts.includes(o.name)) arm.push(o); });
    const p = new THREE.Vector3();
    const meas = (stride) => {
      let best = 1e9, bp = null;
      for (const m of arm) {
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += stride) {
          p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          const c = Math.hypot(p.x - LX, p.z - LZ) - RAD(p.y);
          if (c < best) { best = c; bp = p.clone(); }
        }
      }
      return { c: best, pt: bp };
    };
    const angOf = (q, ax) => 2 * Math.atan2(q.x * ax.x + q.y * ax.y + q.z * ax.z, q.w);
    const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);

    fa.reset(); fa.trigger();
    let g = 0, best = { c: 1e9 };
    while (fa.active && g++ < 200000) {
      const s = fa.state();
      if (s.stage > 1) break;
      if (s.stage === 1) {
        const m = meas(40);
        if (m.c < best.c) {
          best = {
            c: m.c, seg: s.seg, local: s.local,
            pose: { j1: angOf(fa.rigs.J1.quaternion, AY), j2: angOf(fa.rigs.J2.quaternion, AX), j3: angOf(fa.rigs.J3.quaternion, AX), j5: angOf(fa.rigs.J5.quaternion, AX) },
          };
        }
      }
      fa.update(0.01);
    }
    fa.active = false;
    fa.setPose(best.pose);
    v.root.updateMatrixWorld(true);
    const fin = meas(1);
    return {
      seg: best.seg, local: +best.local.toFixed(3),
      clearanceMM: Math.round(fin.c / MM), c: +fin.c.toFixed(4),
      pose: Object.fromEntries(Object.entries(best.pose).map(([k, x]) => [k, +x.toFixed(3)])),
      pt: fin.pt.toArray().map(n => +n.toFixed(3)),
      axisMM: Math.round((Math.hypot(fin.pt.x - LX, fin.pt.z - LZ)) / MM),
    };
  });
  console.log('closest ' + JSON.stringify(res));
  await wait(300);

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((pp, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(pp[0], pp[1], pp[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
      v.renderer.render(v.scene, v.camera);
    }, pos, tgt, fov);
    await wait(350);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, n + '.png') }); console.log('  ' + n); };

  const t = res.pt;
  const L = [-0.6019, 2.75, -2.0842];                 // 灯头中心
  const mid = [(L[0] + t[0]) / 2, 2.74, (L[2] + t[2]) / 2];
  await cam([mid[0] + 0.62, mid[1] + 0.30, mid[2] + 1.85], mid, 40);
  await shot('_l103_flow2_gap');
  await cam([mid[0] + 1.55, mid[1] + 0.55, mid[2] + 1.35], mid, 40);
  await shot('_l103_flow2_gap2');
  await cam([mid[0] - 0.15, 3.30, mid[2] + 1.30], [mid[0], 2.86, mid[2]], 42);   // 俯视看空隙
  await shot('_l103_flow2_gap3');

  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
