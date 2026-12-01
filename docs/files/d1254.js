/* probe_vdisc.js —— 只查「喷胶阀 · 安装盘」这一个网格的真实形状（顶点统计，不信包围盒） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9585;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_vd_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);

    const r = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, MM = 1 / 0.00238555;
      v.scene.updateMatrixWorld(true);
      const names = ['喷胶阀 · 安装盘', '喷胶阀 · 阀体', '喷胶阀 · 足板与支架'];
      const out = [];
      for (const nm of names) {
        let o = null;
        v.scene.traverse(x => { if (x.isMesh && x.name === nm) o = x; });
        if (!o) { out.push({ nm, err: 1 }); continue; }
        const pa = o.geometry.attributes.position, m = o.matrixWorld, p = new T.Vector3();
        const xs = [], ys = [], zs = [];
        for (let i = 0; i < pa.count; i++) { p.fromBufferAttribute(pa, i).applyMatrix4(m); xs.push(p.x); ys.push(p.y); zs.push(p.z); }
        const bb = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), z0: Math.min(...zs), z1: Math.max(...zs) };
        const cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2;
        // 半径分布（2 mm 一档）
        const h = {};
        for (let i = 0; i < xs.length; i++) { const k = Math.round(Math.hypot(xs[i] - cx, zs[i] - cz) * MM / 2) * 2; h[k] = (h[k] || 0) + 1; }
        const rad = Object.keys(h).map(Number).sort((a, b2) => a - b2);
        // 高度分布（2 mm 一档）
        const hy = {};
        for (const y of ys) { const k = Math.round(y * MM / 2) * 2; hy[k] = (hy[k] || 0) + 1; }
        out.push({
          nm, verts: pa.count,
          bb: [bb.x0, bb.y0, bb.z0, bb.x1, bb.y1, bb.z1].map(n => +n.toFixed(4)),
          sizeMM: [+((bb.x1 - bb.x0) * MM).toFixed(1), +((bb.y1 - bb.y0) * MM).toFixed(1), +((bb.z1 - bb.z0) * MM).toFixed(1)],
          rHist: rad.filter(k => h[k] > 2).map(k => k + ':' + h[k]).join(' '),
          rMax: rad.filter(k => h[k] > 2).slice(-1)[0],
          yHist: Object.keys(hy).map(Number).sort((a, b2) => a - b2).filter(k => hy[k] > 2).map(k => k + ':' + hy[k]).join(' '),
        });
      }
      return out;
    });
    for (const o of r) console.log(JSON.stringify(o));
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
