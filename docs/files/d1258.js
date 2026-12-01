/* probe_vslice.js —— 阀组按 y 分层切片，看每一层在 x/z 上的实际占据范围
 * 目的：确认「针尖」是细长针还是一根长管；确认安装盘上方是否有阀体挡路
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9599;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_vs_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const out = await pg.evaluate(() => {
      const THREE = window.__THREE, v = window.__twin;
      v.root.updateMatrixWorld(true);
      let vg = null;
      v.scene.traverse(o => { if (o.name === '喷胶阀' && o.parent === v.scene) vg = o; });
      if (!vg) return { err: 'no group' };

      const DISC = { cx: -0.63471, cz: 0.87296 };
      const bins = new Map();  // y 50mm 箱 → 统计
      const sub = new Map();   // mesh → y 区间
      vg.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes) return;
        const pa = o.geometry.attributes.position, m = o.matrixWorld, p = new THREE.Vector3();
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < pa.count; i++) {
          p.fromBufferAttribute(pa, i).applyMatrix4(m);
          lo = Math.min(lo, p.y); hi = Math.max(hi, p.y);
          const k = Math.floor(p.y / 0.05) * 0.05;
          let b2 = bins.get(k); if (!b2) { b2 = { n: 0, xmin: 9, xmax: -9, zmin: 9, zmax: -9, names: new Set() }; bins.set(k, b2); }
          b2.n++;
          if (p.x < b2.xmin) b2.xmin = p.x; if (p.x > b2.xmax) b2.xmax = p.x;
          if (p.z < b2.zmin) b2.zmin = p.z; if (p.z > b2.zmax) b2.zmax = p.z;
          b2.names.add(o.name);
        }
        sub.set(o.name, [+lo.toFixed(5), +hi.toFixed(5)]);
      });
      const rows = [...bins.entries()].sort((a, b) => a[0] - b[0]).map(([k, o]) => ({
        yLo: +k.toFixed(3), yHi: +(k + 0.05).toFixed(3), verts: o.n,
        x: [+o.xmin.toFixed(3), +o.xmax.toFixed(3)], z: [+o.zmin.toFixed(3), +o.zmax.toFixed(3)],
        cx: +((o.xmin + o.xmax) / 2).toFixed(3), cz: +((o.zmin + o.zmax) / 2).toFixed(3),
        wmm: +((o.xmax - o.xmin) * 418.9).toFixed(0), dmm: +((o.zmax - o.zmin) * 418.9).toFixed(0),
        distToDiscAxisMM: +(Math.hypot((o.xmin + o.xmax) / 2 - DISC.cx, (o.zmin + o.zmax) / 2 - DISC.cz) * 418.9).toFixed(0),
        names: [...o.names].join('|'),
      }));
      return { discTop: 2.292, rows, sub: Object.fromEntries(sub) };
    });
    console.log(JSON.stringify(out, null, 1));
    fs.writeFileSync(path.join(__dirname, 'vslice.json'), JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
