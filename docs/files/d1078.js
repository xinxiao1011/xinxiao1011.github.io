/* probe_cupkids.js —— CUP_SEATED 里有哪些子件（弄清哪一件才是被吸的吸盘）
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9607;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_ck_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1000);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin;
      v.root.updateMatrixWorld(true);
      const dump = (root, tag) => {
        const rows = [];
        root.traverse(o => {
          if (!o.isMesh || !o.geometry) return;
          const bb = new T.Box3().setFromObject(o);
          rows.push({ name: o.name || '(noname)', parent: o.parent.name || o.parent.type, y: [+bb.min.y.toFixed(4), +bb.max.y.toFixed(4)], x: [+(bb.min.x).toFixed(3), +(bb.max.x).toFixed(3)], z: [+(bb.min.z).toFixed(3), +(bb.max.z).toFixed(3)], tris: o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3, vis: o.visible });
        });
        return { tag, root: root.name, n: rows.length, rows };
      };
      let cup = null, grip = null;
      v.scene.traverse(o => { if (o.name === 'CUP_SEATED') cup = o; if (o.name === 'GRIP_SEATED') grip = o; });
      return { cup: dump(cup, 'CUP'), grip: dump(grip, 'GRIP'), cupLocal: cup.position.toArray(), gripLocal: grip.position.toArray() };
    });
    console.log(JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
