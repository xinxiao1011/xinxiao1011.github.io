// 第 103 轮：三色灯增高前后对比 + 近景 + 流程二最近点（HUD 已隐）
// node tools/qa/_lamp103_shot.js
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
const W = 1000, H = 850;

const hideHud = () => {
  if (window.__hudHidden) return;
  const st = document.createElement('style');
  st.textContent = '#app > *:not(#stage), #stage > *:not(canvas) { display:none !important; }';
  document.head.appendChild(st);
  const stage = document.getElementById('stage');
  if (stage) { stage.style.position = 'fixed'; stage.style.left = '0'; stage.style.top = '0'; stage.style.width = '1000px'; stage.style.height = '850px'; stage.style.zIndex = '1'; }
  try { window.__twin.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
  document.querySelectorAll('.overlay').forEach(e => e.remove());
  document.querySelectorAll('.label3d').forEach(e => { e.style.display = 'none'; });
  window.__hudHidden = true;
};

(async () => {
  await new Promise(r => server.listen(9326, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });

  const open = async (hmm) => {
    const p = await b.newPage(); await p.setViewport({ width: W, height: H });
    await p.evaluateOnNewDocument((h) => { window.__LAMP_H_MM = h; }, hmm);
    await p.goto('http://127.0.0.1:9326/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await p.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(900);
    await p.evaluate(hideHud);
    return p;
  };
  const cam = async (p, pos, tgt, fov) => {
    await p.evaluate((pp, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(pp[0], pp[1], pp[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
      v.renderer.render(v.scene, v.camera);
    }, pos, tgt, fov);
    await wait(350);
  };
  const shot = async (p, name) => { await p.screenshot({ path: path.join(OUT, name + '.png') }); console.log('  ' + name); };

  // —— ① 增高前：311 mm（等于第 50 轮"与芯片台齐平"的效果）
  let pg = await open(311);
  let info = await pg.evaluate(() => ({ drop: window.__twin.lampDrop }));
  console.log('before ' + JSON.stringify(info.drop));
  await pg.evaluate(() => { window.__twin.setAnimationPlaying(false); window.__twin.setAutoRotate(false); window.__twin.resetView(); });
  await wait(400);
  await cam(pg, [1.62, 2.62, -0.10], [-0.60, 2.10, -2.05], 30);   // 同一条机位看灯
  await shot(pg, '_l103_before_side');
  await pg.evaluate(() => { window.__twin.resetView(); }); await wait(300);
  await shot(pg, '_l103_before_full');
  await pg.close();

  // —— ② 增高后：578 mm
  pg = await open(578);
  info = await pg.evaluate(() => ({ drop: window.__twin.lampDrop }));
  console.log('after  ' + JSON.stringify(info.drop));
  await pg.evaluate(() => { window.__twin.setAnimationPlaying(false); window.__twin.setAutoRotate(false); window.__twin.resetView(); });
  await wait(400);
  await shot(pg, '_l103_after_full');
  await cam(pg, [1.62, 2.62, -0.10], [-0.60, 2.30, -2.05], 30);
  await shot(pg, '_l103_after_side');
  await cam(pg, [-0.16, 2.55, -1.28], [-0.60, 2.62, -2.05], 30);   // 3/4 近景
  await shot(pg, '_l103_after_persp');
  await cam(pg, [-0.62, 3.42, -1.56], [-0.60, 2.95, -2.05], 26);   // 灯头 + 顶盖
  await shot(pg, '_l103_after_head');

  // —— ③ 流程二最近点：在 stage 1（流程二）内逐帧找最近的一帧，再回到那一帧构图
  const near = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction, THREE = window.__THREE;
    const LX = -0.6019, LZ = -2.0842;
    const arm = [];
    v.root.traverse(o => { if (o.isMesh && o.visible && v.armParts.includes(o.name)) arm.push(o); });
    const RAD = (y) => {
      const MM = 0.00238555;
      if (y >= 2.6521 && y <= 3.0290) return 32 * MM;      // 灯头
      if (y >= 1.6550 && y <= 2.6568) return 10 * MM;      // 立柱
      if (y >= 1.7027 && y <= 1.7600) return 41 * MM;      // 底座
      if (y >= 1.6502 && y <= 1.7218) return 55 * MM;      // 法兰
      return 0;
    };
    const p = new THREE.Vector3();
    const meas = (step) => {
      let best = 1e9, bp = null;
      for (const m of arm) {
        const pos = m.geometry.attributes.position;
        const st = step ? Math.max(1, Math.floor(pos.count / step)) : 1;
        for (let i = 0; i < pos.count; i += st) {
          p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          const c = Math.hypot(p.x - LX, p.z - LZ) - RAD(p.y);
          if (c < best) { best = c; bp = p.clone(); }
        }
      }
      return { c: best, pt: bp };
    };
    // 单遍扫 stage 1（流程二）：逐帧量间隙，记下最近一帧的关节角；扫完用 setPose 回到那一帧
    const angOf = (q, ax) => 2 * Math.atan2(q.x * ax.x + q.y * ax.y + q.z * ax.z, q.w);
    const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);
    fa.reset(); fa.trigger();
    let g = 0, best = { c: 1e9 };
    while (fa.active && g++ < 200000) {
      const s = fa.state();
      if (s.stage > 1) break;
      if (s.stage === 1 && g % 3 === 0) {
        const m = meas(80);
        if (m.c < best.c) {
          best = {
            c: m.c, seg: s.seg, local: s.local,
            pose: {
              j1: angOf(fa.rigs.J1.quaternion, AY),
              j2: angOf(fa.rigs.J2.quaternion, AX),
              j3: angOf(fa.rigs.J3.quaternion, AX),
              j5: angOf(fa.rigs.J5.quaternion, AX),
            },
          };
        }
      }
      fa.update(0.01);
    }
    fa.active = false;
    if (best.pose) fa.setPose(best.pose);
    v.setAnimationPlaying(false); v.setAutoRotate(false);
    v.root.updateMatrixWorld(true);
    const fin = meas(1);
    return {
      seg: best.seg, local: +(best.local || 0).toFixed(3),
      clearanceMM: Math.round(fin.c / 0.00238555),
      c: +fin.c.toFixed(4),
      pose: best.pose ? Object.fromEntries(Object.entries(best.pose).map(([k, x]) => [k, +x.toFixed(3)])) : null,
      pt: fin.pt.toArray().map(n => +n.toFixed(3)),
    };
  });
  console.log('flow2 near ' + JSON.stringify(near));
  await wait(300);
  const t = near.pt;
  await cam(pg, [t[0] + 0.62, t[1] + 0.42, t[2] + 0.86], [(-0.6019 + t[0]) / 2, (t[1] + 2.75) / 2, (-2.0842 + t[2]) / 2], 34);
  await shot(pg, '_l103_flow2_gap');
  await cam(pg, [t[0] - 0.30, t[1] + 0.30, t[2] + 1.05], [(-0.6019 + t[0]) / 2, 2.72, (-2.0842 + t[2]) / 2], 30);
  await shot(pg, '_l103_flow2_gap2');

  await pg.close();
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
