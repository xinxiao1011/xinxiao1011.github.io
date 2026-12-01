/* 第 114 轮 · 快进跑完 10 段流程：检查挂/取时机与最终归位 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9464;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
      protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_sm114_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
    });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await new Promise(r => setTimeout(r, 800));
    const o = await pg.evaluate(() => {
      const v = window.__twin, fa = v.flowAction;
      const log = [];
      let err = null, maxDetach = 0, detachAt = '';
      fa.trigger();
      const seatP = v.gripSeated.position.clone();
      try {
        for (let k = 0; k < 60000 && fa.active; k++) {
          fa.update(0.05);
          if (fa.toolHeld) {
            // 挂上时：夹爪顶面应始终贴着法兰面（相对 J6 原点 0 附近）
            const bb = new window.__THREE.Box3().setFromObject(v.gripSeated);
            const j6 = fa.rigs.J6.getWorldPosition(new window.__THREE.Vector3());
            const d = Math.abs(bb.max.y - j6.y) * 419.1;
            if (d > maxDetach) { maxDetach = d; detachAt = fa.stage + '/' + fa.seg; }
          }
          if (k % 400 === 0) log.push(fa.stage + '.' + fa.seg + (fa.toolHeld ? 'T' : '-'));
        }
      } catch (e) { err = e.message + '\n' + (e.stack || '').split('\n')[1]; }
      const bb = new window.__THREE.Box3().setFromObject(v.gripSeated);
      return {
        err, active: fa.active, stage: fa.stage, seg: fa.seg,
        maxDetachMM: +maxDetach.toFixed(1), detachAt,
        parent: v.gripSeated.parent ? (v.gripSeated.parent.name || v.gripSeated.parent.type) : 'none',
        pos: v.gripSeated.position.toArray().map(n => +n.toFixed(4)),
        seat: seatP.toArray().map(n => +n.toFixed(4)),
        topY: +bb.max.y.toFixed(5), botY: +bb.min.y.toFixed(5),
        toolHeld: fa.toolHeld,
        trace: log.join(' '),
      };
    });
    console.log(JSON.stringify(o, null, 1));
  } catch (e) { console.error('FAIL', e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
