/* probe_vgroup.js —— 查清「含安装盘的 scene 直属组」到底包含哪些网格
 * 输出：层级链、每个 mesh 的世界包围盒（x/y/z 范围 + 尺寸）、按 y 排序
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9598;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_vg_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const out = await pg.evaluate(() => {
      const THREE = window.__THREE, v = window.__twin;
      v.root.updateMatrixWorld(true);
      const chains = [], groups = new Map();
      v.scene.traverse(o => { if (o.isMesh && /安装盘/.test(o.name || '')) chains.push(o); });
      const res = [];
      for (const m of chains) {
        const chain = []; let q = m;
        while (q) { chain.unshift(q.name || q.type); if (q.parent === v.scene) break; q = q.parent; }
        let top = m; while (top.parent && top.parent !== v.scene) top = top.parent;
        if (!groups.has(top)) groups.set(top, []);
        groups.get(top).push(m);
        res.push({ mesh: m.name, chain: chain.join(' / '), topName: top.name || top.type, topType: top.type });
      }
      const rows = [];
      for (const [top, _] of groups) {
        let n = 0;
        top.traverse(o => {
          if (!o.isMesh || !o.geometry) return;
          n++;
          o.geometry.computeBoundingBox();
          const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
          rows.push({
            name: o.name || '(noname)',
            y: [+bb.min.y.toFixed(5), +bb.max.y.toFixed(5)],
            x: [+bb.min.x.toFixed(4), +bb.max.x.toFixed(4)],
            z: [+bb.min.z.toFixed(4), +bb.max.z.toFixed(4)],
            hmm: +((bb.max.y - bb.min.y) * 418.9).toFixed(1),
            tris: o.geometry.index ? o.geometry.index.count / 3 : (o.geometry.attributes.position.count / 3),
          });
        });
        rows.push({ name: '=== 共 ' + n + ' 个 mesh ===' });
      }
      rows.sort((a, b) => (a.y && b.y) ? a.y[0] - b.y[0] : 0);
      return { groups: res, rows, topCount: groups.size };
    });
    console.log(JSON.stringify(out, null, 1));
    fs.writeFileSync(path.join(__dirname, 'vgroup.json'), JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
