/* 第 114 轮 · 流程中量：盒子 / 爪指 / 法兰 三者的相对高度（以法兰面为 0） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9463;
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
      headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_m114_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-extensions'],
    });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(900);
    await pg.evaluate(() => { window.__twin.flowAction.trigger(); });
    await wait(Number(process.env.WAIT||5850));
    const o = await pg.evaluate(() => {
      const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
      const K = 1000 / 2.386016545956327;
      const fl = fa.rigs.J6.getWorldPosition(new THREE.Vector3()).y;
      const rel = y => +((y - fl) * K).toFixed(1);
      const bbg = new THREE.Box3().setFromObject(v.gripSeated);
      const bbx = new THREE.Box3().setFromObject(fa.box);
      const gp = fa.gripPoint();
      // 夹爪本件：按 y 分层统计半径，找爪指区（下半段最窄的两块）
      const gs = v.gripSeated;
      const bins = new Map();
      const p = new THREE.Vector3();
      gs.traverse(m => {
        if (!m.isMesh) return;
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          const b = Math.round((p.y - fl) * K / 5) * 5;
          const cur = bins.get(b) || { n: 0, xz: 0 };
          cur.n++; cur.xz = Math.max(cur.xz, Math.hypot(p.x, p.z));
          bins.set(b, cur);
        }
      });
      const layers = [...bins.entries()].sort((a, c) => a[0] - c[0])
        .map(([y, a]) => y + ':' + (a.xz * K).toFixed(0));
      return {
        stage: fa.stage, seg: fa.seg, held: !!fa.held,
        flangeY: +fl.toFixed(4),
        grip: { top: rel(bbg.max.y), bot: rel(bbg.min.y) },
        box: { top: rel(bbx.max.y), bot: rel(bbx.min.y) },
        boxPosY: +fa.box.position.y.toFixed(4),
        gripPoint: +gp.y.toFixed(4),
        gripPointRelMM: rel(gp.y),
        dropNow: +(gp.y - fa.box.position.y).toFixed(4),
        layersMM: layers,
      };
    });
    console.log(JSON.stringify(o, null, 1));
    await pg.evaluate(() => { window.__twin.flowAction.reset(); });
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
