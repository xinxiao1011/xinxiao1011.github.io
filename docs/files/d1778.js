// 第 113 轮：喷胶阀装配后多机位出图（v2 —— 独立端口 + 完整异常捕获）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const PORT = 9441;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const S = 2.386016545956327e-3;
const TOPY = 2.1202;

(async () => {
  let b = null;
  try {
    await new Promise((res, rej) => { server.on('error', rej); server.listen(PORT, res); });
    console.log('server on', PORT);
    b = await puppeteer.launch({
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      headless: 'new', protocolTimeout: 600000,
      userDataDir: path.join(os.tmpdir(), 'wb_shot_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox',
             '--disable-extensions', '--no-first-run', '--disable-background-networking']
    });
    console.log('launched');
    const pg = await b.newPage();
    await pg.setViewport({ width: 1080, height: 800 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(900);

    const info = await pg.evaluate(() => {
      const v = window.__twin, TH = window.__THREE;
      const g = v.sprayValve && v.sprayValve.group;
      if (!g) return { err: 'no valve' };
      const bb = new TH.Box3().setFromObject(g);
      return {
        children: g.children.length,
        bb: [bb.min.toArray().map(x => +x.toFixed(4)), bb.max.toArray().map(x => +x.toFixed(4))],
        topMM: +((bb.max.y - 2.1202) / 2.386016545956327e-3).toFixed(1),
        botMM: +((bb.min.y - 2.1202) / 2.386016545956327e-3).toFixed(1),
        wMM: +((bb.max.x - bb.min.x) / 2.386016545956327e-3).toFixed(1),
        dMM: +((bb.max.z - bb.min.z) / 2.386016545956327e-3).toFixed(1),
        names: g.children.map(o => o.name.replace('喷胶阀 · ', '') + ':' + (o.geometry.index ? o.geometry.index.count / 3 : 0)),
        tris: g.children.reduce((a, o) => a + (o.geometry.index ? o.geometry.index.count / 3 : 0), 0),
        parts: v.meshes.length,
      };
    });
    console.log('INFO', JSON.stringify(info, null, 1));

    await pg.evaluate(() => {
      const st = document.createElement('style');
      st.textContent = '#app > *:not(#stage), #stage > *:not(canvas){display:none !important;}';
      document.head.appendChild(st);
      const s = document.getElementById('stage');
      s.style.position = 'fixed'; s.style.left = '0'; s.style.top = '0'; s.style.width = '1080px'; s.style.height = '800px'; s.style.zIndex = '1';
      const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
      document.querySelectorAll('.overlay,.label3d,.lb').forEach(e => e.remove());
    });

    // 装配体实际占据 世界 x −0.883 ~ −0.566 / z 0.741 ~ 1.02
    const TG = [-0.722, 2.245, 0.868];
    const shots = [
      ['_s113_p4like', [0.16, 0.60, 1], TG, 0.62, 0.215],   // 对齐用户 p4 机位：正面偏上
      ['_s113_top', [0.00, 1, 0.02], TG, 0.56, 0.175],
      ['_s113_iso', [0.62, 0.72, 0.62], TG, 0.66, 0.225],
      ['_s113_front', [0, 0.28, 1], TG, 0.70, 0.235],
      ['_s113_side', [1, 0.28, -0.12], TG, 0.70, 0.235],
      ['_s113_below', [0.30, -1, 0.42], [-0.773, 2.03, 0.868], 0.62, 0.20],
      ['_s113_wide', [0.60, 0.40, 0.70], TG, 1.30, 0.40],
      ['_s113_desk', [0.55, 0.42, 0.72], [-0.51, 1.98, 1.00], 1.80, 0.46],
    ];
    for (const [nm, d, t, dist, half] of shots) {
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
    }

    /* ---- 装前 / 装后 对比（隐藏阀体后同机位再拍） ---- */
    await pg.evaluate(() => {
      const v = window.__twin, g = v.sprayValve.group;
      g.visible = false;
      try { v.scene.traverse(o => { if (o.isCSS2DObject && /喷胶/.test(o.element && o.element.textContent || '')) o.visible = false; }); } catch (e) { }
    });
    for (const [nm, d, t, dist, half] of [['_s113_before_top', [0.00, 1, 0.02], TG, 0.56, 0.175],
                                          ['_s113_before_iso', [0.16, 0.60, 1], TG, 0.62, 0.215]]) {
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
    }
  } catch (e) {
    console.error('FAIL:', e && e.stack || e);
  } finally {
    try { if (b) await b.close(); } catch (e) { }
    try { server.close(); } catch (e) { }
  }
})();
