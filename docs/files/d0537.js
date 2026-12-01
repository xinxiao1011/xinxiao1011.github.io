// 第 104 轮：流程二（吸盘取放）验证 —— 挂上/放回时刻 + 取走后固定盘状态 + 穿模检查
// node tools/qa/_cup104_flow.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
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
  await new Promise(r => server.listen(9339, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9339/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(700);
  await pg.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '#app > *:not(#stage), #stage > *:not(canvas) { display:none !important; }';
    document.head.appendChild(st);
    const stage = document.getElementById('stage');
    if (stage) { stage.style.position = 'fixed'; stage.style.left = '0'; stage.style.top = '0'; stage.style.width = '1100px'; stage.style.height = '900px'; stage.style.zIndex = '1'; }
    const v = window.__twin; v.setAutoRotate(false); v.setAnimationPlaying(false);
    try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    document.querySelectorAll('.label3d, .lb').forEach(e => { e.style.display = 'none'; });
  });

  // 跑到「挂上吸盘」那一刻
  const r1 = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
    fa.reset(); fa.trigger();
    let g = 0, mounted = null;
    while (fa.active && g++ < 200000) {
      fa.update(0.01);
      if (fa.vacHeld && !mounted) {
        mounted = {
          t: +fa.elapsed.toFixed(2), stage: fa.stage, seg: fa.seg,
          vac: (() => { const bb = new THREE.Box3().setFromObject(fa.vac); return { x: [+bb.min.x.toFixed(4), +bb.max.x.toFixed(4)], y: [+bb.min.y.toFixed(4), +bb.max.y.toFixed(4)], z: [+bb.min.z.toFixed(4), +bb.max.z.toFixed(4)] }; })(),
          j6: (() => { const p = fa.rigs.J6.getWorldPosition(new THREE.Vector3()); return p.toArray().map(n => +n.toFixed(4)); })(),
        };
        break;
      }
    }
    fa.paused = true;
    v.setAnimationPlaying(false);
    v.root.updateMatrixWorld(true);
    return { mounted, stage: fa.stage, seg: fa.seg, plate: v.cupMountPlate ? 'ok' : 'missing' };
  });
  console.log('mounted', JSON.stringify(r1));

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((pp, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(pp[0], pp[1], pp[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
      v.renderer.render(v.scene, v.camera);
    }, pos, tgt, fov);
    await wait(320);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, '_c104f_' + n + '.png') }); };

  const A = [-0.4425, 0.871];
  await cam([A[0] + 0.20, 2.42, A[1] - 0.28], [A[0], 2.12, A[1]], 24); await shot('mounted_top');
  await cam([A[0] + 0.02, 1.66, A[1] + 0.02], [A[0], 2.06, A[1]], 26); await shot('mounted_under');

  // 继续跑完整流程二，看放回后是否逐位一致
  const r2 = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
    fa.paused = false; v.setAnimationPlaying(true);
    let g = 0, back = null;
    while (fa.active && g++ < 400000) {
      fa.update(0.01);
      if (!fa.vacHeld && back === null && fa.elapsed > 20) {
        back = { t: +fa.elapsed.toFixed(2), stage: fa.stage, seg: fa.seg };
        break;
      }
    }
    fa.paused = true; v.setAnimationPlaying(false); v.root.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(fa.vac);
    const p = new THREE.Vector3(); fa.vac.getWorldPosition(p);
    return {
      back, pos: p.toArray().map(n => +n.toFixed(4)),
      bb: { x: [+bb.min.x.toFixed(4), +bb.max.x.toFixed(4)], y: [+bb.min.y.toFixed(4), +bb.max.y.toFixed(4)], z: [+bb.min.z.toFixed(4), +bb.max.z.toFixed(4)] },
      parent: fa.vac.parent.type,
    };
  });
  console.log('returned', JSON.stringify(r2));
  await cam([A[0] + 0.02, 1.66, A[1] + 0.02], [A[0], 2.06, A[1]], 26); await shot('returned_under');

  if (errs.length) console.log('--- errs ---\n' + errs.join('\n'));
  await b.close(); server.close();
})();
