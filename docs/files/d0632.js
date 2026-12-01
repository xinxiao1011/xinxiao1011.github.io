/* 第 114 轮 · 交付图：改前（旧姿态）/ 改后（贴合）/ 俯视对中 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9465;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let b = null;
  try {
    await new Promise((res, rej) => { server.on('error', rej); server.listen(PORT, res); });
    b = await puppeteer.launch({
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_d114_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-extensions'],
    });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1080, height: 820 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(900);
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
    const pose = async P => {
      await pg.evaluate(p => { window.__twin.flowAction.setPose(p); }, P);
      await wait(80);
    };
    const shoot = async (nm, d, t, dist, half) => {
      await pg.evaluate((dir, tgt, dd, hh) => {
        const v = window.__twin, c = v.camera, TH = window.__THREE;
        const tg = new TH.Vector3(tgt[0], tgt[1], tgt[2]);
        c.position.copy(new TH.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(dd).add(tg));
        c.up.set(0, 1, 0); c.lookAt(tg);
        c.fov = 2 * Math.atan(hh / dd) * 180 / Math.PI; c.updateProjectionMatrix();
        v.controls.target.copy(tg); v.controls.update(); v.renderer.render(v.scene, c);
      }, d, t, dist, half);
      await wait(200);
      await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
      console.log('shot', nm);
    };

    const OLD = { j1: 0.1721, j2: 0.8640, j3: 0.3030, j5: 0.4038 };
    const NEW = { j1: 0.1756, j2: 0.8525, j3: 0.3973, j5: 0.3210 };
    // 同一机位：斜前特写
    await pose(OLD);
    await shoot('_s114_before_gap', [0.50, 0.26, 0.72], [-0.202, 2.150, 0.878], 0.40, 0.052);
    await pose(NEW);
    await shoot('_s114_after_flush', [0.50, 0.26, 0.72], [-0.202, 2.150, 0.878], 0.40, 0.052);
    // 侧视（看缝）
    await pose(OLD);
    await shoot('_s114_before_side', [1, 0.05, 0.02], [-0.202, 2.152, 0.8685], 0.34, 0.042);
    await pose(NEW);
    await shoot('_s114_after_side', [1, 0.05, 0.02], [-0.202, 2.152, 0.8685], 0.34, 0.042);
    // 俯视对中（法兰盖住盘）
    await shoot('_s114_after_top', [0.02, 1, 0.06], [-0.205, 2.13, 0.868], 0.30, 0.062);
    // 抬起后
    await pg.evaluate(() => {
      const fa = window.__twin.flowAction;
      fa.setToolMounted(true);
      fa.setPose({ j1: 0.1756, j2: 0.7204, j3: 0.4260, j5: 0.4244 });
    });
    await wait(120);
    await shoot('_s114_picked', [0.58, 0.30, 0.70], [-0.205, 2.22, 0.868], 0.58, 0.13);
    await pg.evaluate(() => { const fa = window.__twin.flowAction; fa.setPose({ j1: 0.1756, j2: 0.8525, j3: 0.3973, j5: 0.3210 }); fa.setToolMounted(false); });
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
