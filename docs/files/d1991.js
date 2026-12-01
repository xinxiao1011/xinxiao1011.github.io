/* 第 114 轮 · 验收：法兰与盘顶的贴合量 + 吸取后随臂运动 + 特写出图 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9460;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const K = 1000 / 2.386016545956327;      // 世界 → mm

(async () => {
  let b = null;
  try {
    await new Promise((res, rej) => { server.on('error', rej); server.listen(PORT, res); });
    b = await puppeteer.launch({
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_v114_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-extensions'],
    });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1080, height: 820 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    pg.on('console', m => { const t = m.text(); if (/error|Error/.test(t) && !/favicon/.test(t)) console.log('[console]', t); });
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(900);

    const M = await pg.evaluate(() => {
      const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
      const K = 1000 / 2.386016545956327;
      const P = { j1: 0.1756, j2: 0.8525, j3: 0.3973, j5: 0.3210 };
      fa.setPose(P);
      const J6 = fa.rigs.J6;
      const j6 = J6.getWorldPosition(new THREE.Vector3());
      const fl = v.root.getObjectByName('IRB_J6_FLANGE');
      // 法兰底面：自下而上打 8 个方向 × r 12/18/24 mm
      const ray = new THREE.Raycaster();
      let minFaceY = 1e9, maxFaceY = -1e9;
      for (const r of [12, 16, 20, 24, 26]) {
        for (let a = 0; a < 360; a += 30) {
          const ang = a * Math.PI / 180;
          const org = new THREE.Vector3(j6.x + Math.cos(ang) * r / K, j6.y - 0.15, j6.z + Math.sin(ang) * r / K);
          ray.set(org, new THREE.Vector3(0, 1, 0)); ray.far = 0.3;
          const hit = ray.intersectObject(fl, false)[0];
          if (hit) { minFaceY = Math.min(minFaceY, hit.point.y); maxFaceY = Math.max(maxFaceY, hit.point.y); }
        }
      }
      // 夹爪盘顶（此时被法兰盖住，用之前实测值）
      const gsBB = new THREE.Box3().setFromObject(v.gripSeated);
      return {
        j6: [+(j6.x).toFixed(5), +(j6.y).toFixed(5), +(j6.z).toFixed(5)],
        faceY: [+minFaceY.toFixed(5), +maxFaceY.toFixed(5)],
        faceFlatMM: +((maxFaceY - minFaceY) * K).toFixed(3),
        gapMM: +((minFaceY - 2.12740) * K).toFixed(3),
        lateralMM: [+((j6.x + 0.20527) * K).toFixed(2), +((j6.z - 0.86750) * K).toFixed(2)],
        discTop: 2.12740,
        gripBB: gsBB.max.y,
      };
    });
    console.log('DOCK', JSON.stringify(M, null, 1));

    // 出图：贴合特写（不要 UI）
    await pg.evaluate(() => {
      const st = document.createElement('style');
      st.textContent = '#app > *:not(#stage), #stage > *:not(canvas){display:none !important;}';
      document.head.appendChild(st);
      const s = document.getElementById('stage');
      s.style.position = 'fixed'; s.style.left = '0'; s.style.top = '0';
      s.style.width = '1080px'; s.style.height = '820px'; s.style.zIndex = '1';
      const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
    });
    const shoot = async (nm, d, t, dist, half) => {
      await pg.evaluate((dir, tgt, dd, hh) => {
        const v = window.__twin, c = v.camera, TH = window.__THREE;
        const tg = new TH.Vector3(tgt[0], tgt[1], tgt[2]);
        c.position.copy(new TH.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(dd).add(tg));
        c.up.set(0, 1, 0); c.lookAt(tg);
        c.fov = 2 * Math.atan(hh / dd) * 180 / Math.PI; c.updateProjectionMatrix();
        v.controls.target.copy(tg); v.controls.update(); v.renderer.render(v.scene, c);
      }, d, t, dist, half);
      await wait(240);
      await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
      console.log('shot', nm);
    };
    await shoot('_s114_dock_closeup', [0.42, 0.30, 0.72], [-0.202, 2.132, 0.872], 0.34, 0.045);
    await shoot('_s114_dock_side2', [1, 0.06, 0.06], [-0.202, 2.132, 0.8685], 0.30, 0.038);
    await shoot('_s114_dock_above', [0.05, 1, 0.10], [-0.205, 2.13, 0.868], 0.34, 0.075);

    // 挂上 → 抬到 toolAbove → 看夹爪是否跟着走
    const after = await pg.evaluate(() => {
      const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
      fa.setToolMounted(true);
      fa.setPose({ j1: 0.1756, j2: 0.7204, j3: 0.4260, j5: 0.4244 });
      const bb = new THREE.Box3().setFromObject(v.gripSeated);
      const j6 = fa.rigs.J6.getWorldPosition(new THREE.Vector3());
      const gs = v.gripSeated;
      let par = gs.parent ? gs.parent.name || gs.parent.type : 'none';
      return {
        parent: par,
        j6y: +j6.y.toFixed(5),
        gripTopY: +bb.max.y.toFixed(5),
        gripBotY: +bb.min.y.toFixed(5),
        topAboveFlangeMM: +((bb.max.y - j6.y) * 1000 / 2.386016545956327).toFixed(2),
      };
    });
    console.log('AFTER MOUNT', JSON.stringify(after, null, 1));
    await shoot('_s114_carry_iso', [0.62, 0.42, 0.68], [-0.205, 2.20, 0.868], 0.55, 0.13);
    await shoot('_s114_carry_side', [1, 0.10, 0.10], [-0.205, 2.22, 0.868], 0.60, 0.14);

    // 放回
    const back = await pg.evaluate(() => {
      const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
      fa.setPose({ j1: 0.1756, j2: 0.8525, j3: 0.3973, j5: 0.3210 });
      fa.setToolMounted(false);
      const bb = new THREE.Box3().setFromObject(v.gripSeated);
      return {
        parent: v.gripSeated.parent ? (v.gripSeated.parent.name || v.gripSeated.parent.type) : 'none',
        maxY: +bb.max.y.toFixed(5), minY: +bb.min.y.toFixed(5),
      };
    });
    console.log('AFTER RELEASE', JSON.stringify(back, null, 1));
    await shoot('_s114_back_iso', [0.55, 0.35, 0.72], [-0.205, 2.05, 0.868], 0.52, 0.13);
  } catch (e) {
    console.error('FAIL:', e && e.stack || e);
  } finally {
    try { if (b) await b.close(); } catch (e) { }
    try { server.close(); } catch (e) { }
  }
})();
