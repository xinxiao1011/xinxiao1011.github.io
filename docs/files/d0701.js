// 流程八「夹紧」瞬间：新 STL 夹爪与盒子的配合近景（第 102 轮，HUD 已隐）
// node tools/qa/_grip102_f8.js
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
  await new Promise(r => server.listen(9319, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 850 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9319/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });
  await wait(1000);

  const seek = async (seg, local, stg) => {
    const st = await pg.evaluate((sg, lc, stg) => {
      const v = window.__twin, fa = v.flowAction;
      if (!window.__hudHidden) {
        const st = document.createElement('style');
        st.textContent = '#app > *:not(#stage), #stage > *:not(canvas) { display:none !important; }';
        document.head.appendChild(st);
        const stage = document.getElementById('stage');
        if (stage) { stage.style.position = 'fixed'; stage.style.left = '0'; stage.style.top = '0'; stage.style.width = '1000px'; stage.style.height = '850px'; stage.style.zIndex = '1'; }
        window.__hudHidden = true;
      }
      fa.reset(); fa.trigger();
      const STG = stg == null ? 7 : stg;
      let g = 0;
      while (fa.active && g++ < 60000) {
        const s = fa.state();
        if (s.stage > STG) break;
        if (s.stage === STG && (s.seg > sg || (s.seg === sg && s.local >= lc))) break;
        fa.update(0.02);
      }
      fa.active = false;
      v.setAnimationPlaying(false); v.setAutoRotate(false);
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      document.querySelectorAll('.label3d').forEach(e => { e.style.display = 'none'; });
      const p = fa.box.position;
      const THREE = window.__THREE;
      const tb = new THREE.Box3().setFromObject(fa.tool);
      const bb = new THREE.Box3().setFromObject(fa.box);
      return {
        seg: fa.seg, box: [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)],
        grip: +fa.toolGrip.toFixed(2), mounted: !!fa.toolHeld,
        tool: { min: tb.min.toArray().map(v => +v.toFixed(3)), max: tb.max.toArray().map(v => +v.toFixed(3)) },
        boxBB: { min: bb.min.toArray().map(v => +v.toFixed(3)), max: bb.max.toArray().map(v => +v.toFixed(3)) },
        jawZ: fa.jaws ? +fa.jaws[0].jaw.position.z.toFixed(4) : null,
        j6: fa.rigs.J6.getWorldPosition(new THREE.Vector3()).toArray().map(v => +v.toFixed(4)),
        grip: +fa.gripPoint().y.toFixed(4),
        toolPos: fa.tool.position.toArray().map(v => +v.toFixed(4)),
        toolRot: [fa.tool.rotation.x, fa.tool.rotation.y, fa.tool.rotation.z].map(v => +v.toFixed(3)),
        mountZ: fa.toolMountZ,
        j6scale: +fa.rigs.J6.getWorldScale(new THREE.Vector3()).x.toFixed(4),
        toolWorld: fa.tool.getWorldPosition(new THREE.Vector3()).toArray().map(v => +v.toFixed(4)),
        toolScale: +fa.tool.getWorldScale(new THREE.Vector3()).x.toFixed(4),
      };
    }, seg, local, stg);
    await wait(200);
    return st;
  };
  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
      v.renderer.render(v.scene, v.camera);
    }, pos, tgt, fov);
    await wait(400);
  };
  const shot = async name => { await pg.screenshot({ path: path.join(OUT, name + '.png') }); console.log('  ' + name); };

  const BX = 0.4165, BY = 2.0685, BZ = 0.1233;
  // 流程一：夹爪已装到法兰、正夹着盒子（stage 0，seg 6 附近）
  let st1 = await seek(5, 0.99, 0);
  console.log('流程一 ' + JSON.stringify(st1));
  await cam([-0.08 + 0.30, 2.42, -1.2356 + 0.34], [-0.08, 2.39, -1.2356], 30);
  await shot('_g102_f1_a');
  let st = await seek(6, 0.99);
  console.log('夹紧 ' + JSON.stringify(st));
  await cam([BX + 0.10, BY + 0.10, BZ + 0.55], [BX, BY + 0.06, BZ], 34);
  await shot('_g102_f8_a');
  await cam([BX + 0.52, BY + 0.08, BZ + 0.10], [BX, BY + 0.06, BZ], 34);
  await shot('_g102_f8_b');
  st = await seek(7, 0.99);
  console.log('提起 ' + JSON.stringify(st));
  await cam([BX + 0.16, BY + 0.26, BZ + 0.32], [BX, BY + 0.19, BZ], 26);
  await shot('_g102_f8_c');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
