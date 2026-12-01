/* probe_rise.js —— 为什么「法兰抬 55 mm，吸盘只升 23 mm」？逐步打印 J6 与件的 y
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9604;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_pr_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1000);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
      const setP = p => {
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, p[0]);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, p[1]);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, p[2]);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - p[1] - p[2]);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, p[0]);
        v.root.updateMatrixWorld(true);
      };
      let cup = null; v.scene.traverse(o => { if (o.name === 'CUP_SEATED') cup = o; });
      const st = [];
      const snap = tag => {
        const bb = new T.Box3().setFromObject(cup);
        const j6 = new T.Vector3(0, 0, 0).applyMatrix4(fa.rigs.J6.matrixWorld);
        const wp = cup.getWorldPosition(new T.Vector3());
        st.push({
          tag, j6y: +j6.y.toFixed(5), cupTop: +bb.max.y.toFixed(5), cupBot: +bb.min.y.toFixed(5),
          grpWorldY: +wp.y.toFixed(5),
          localPos: cup.position.toArray().map(n => +n.toFixed(5)),
          localScale: cup.scale.toArray().map(n => +n.toFixed(5)),
          autoUpd: cup.matrixAutoUpdate, parent: cup.parent.name || cup.parent.type,
        });
      };
      setP([-0.0157, 0.8456, 0.4155]); snap('贴盘');
      fa.setVacMounted(true); v.root.updateMatrixWorld(true); snap('挂上');
      setP([-0.0157, 0.7960, 0.4285]); v.root.updateMatrixWorld(true); snap('抬55');
      setP([-0.0157, 0.8293, 0.4201]); v.root.updateMatrixWorld(true); snap('降18');
      fa.setVacMounted(false); v.root.updateMatrixWorld(true); snap('放回');
      return st;
    });
    console.log(JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
