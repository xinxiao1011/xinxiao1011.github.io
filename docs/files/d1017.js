/* probe_before2.js —— 点胶阀吸取那一刻：逐帧扫 J6，找「阀顶贴合」的真实高度 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9588;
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
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_bf2_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const res = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction, MM = 1 / 0.00238555;
      const VALVE_TOP = 2.4400, DISC_TOP = 2.2920, CX = -0.63471, CZ = 0.87296;
      fa.reset();
      fa.trigger(); fa.stage = 2; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
      let g = 0, mark = null, prev = false, trace = [];
      while (fa.active && g++ < 30000) {
        const before = fa.valveHeld;
        fa.update(1 / 60);
        if (fa.stage !== 2) break;
        v.root.updateMatrixWorld(true);
        const j6 = fa.rigs.J6.getWorldPosition(new T.Vector3());
        if (!before && fa.valveHeld) {
          mark = { seg: fa.seg, el: +fa.elapsed.toFixed(2), j6: [+j6.x.toFixed(5), +j6.y.toFixed(5), +j6.z.toFixed(5)],
                   seamToDisc: +((j6.y - DISC_TOP) * MM).toFixed(2), seamToTop: +((j6.y - VALVE_TOP) * MM).toFixed(2),
                   eccDisc: +(Math.hypot(j6.x - CX, j6.z - CZ) * MM).toFixed(2) };
        }
        if (g % 20 === 0) trace.push([fa.seg, +(fa.elapsed).toFixed(1), +j6.y.toFixed(4), fa.valveHeld ? 1 : 0]);
        prev = fa.valveHeld;
      }
      return { mark, trace: trace.slice(0, 60), endSeg: fa.seg, held: fa.valveHeld };
    });
    console.log(JSON.stringify(res.mark, null, 1));
    console.log('末段 ' + res.endSeg + ' held=' + res.held);
    console.log('trace(seg,el,y,held): ' + res.trace.map(t => t.join('/')).join('  '));
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
