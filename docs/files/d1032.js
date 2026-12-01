/* round119_bracket.js —— 摄像头支架/本体的精确 y 剖面
 * 对若干个 (x,z) 采样点，从 y 1.9 到 3.12 每 5 mm 判一次实心，输出「实心区间」。
 * 用途：确定腕部要降到什么高度之下、或抬到多高，才能与支架错开。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9564;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_br_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin;
      v.scene.updateMatrixWorld(true);
      const tris = [];
      v.scene.traverse(o => {
        if (!o.isMesh || o.name !== '工作台_工装67' || !o.geometry) return;
        const pos = o.geometry.attributes.position, idx = o.geometry.index, m = o.matrixWorld, p = new T.Vector3();
        const n = idx ? idx.count : pos.count;
        for (let i = 0; i < n; i += 3) {
          const a = idx ? idx.getX(i) : i, bb = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
          const p0 = p.fromBufferAttribute(pos, a).applyMatrix4(m).toArray().slice();
          const p1 = p.fromBufferAttribute(pos, bb).applyMatrix4(m).toArray().slice();
          const p2 = p.fromBufferAttribute(pos, c).applyMatrix4(m).toArray().slice();
          tris.push([p0, p1, p2]);
        }
      });
      const hitX = (px, py, pz, t) => {
        const [A, B, C] = t;
        const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
        const det = e1[0] * 0 + e1[1] * (-e2[2]) + e1[2] * e2[1];
        if (Math.abs(det) < 1e-12) return false;
        const inv = 1 / det;
        const tv = [px - A[0], py - A[1], pz - A[2]];
        const u = (tv[0] * 0 + tv[1] * (-e2[2]) + tv[2] * e2[1]) * inv;
        if (u < 0 || u > 1) return false;
        const q = [tv[1] * e1[2] - tv[2] * e1[1], tv[2] * e1[0] - tv[0] * e1[2], tv[0] * e1[1] - tv[1] * e1[0]];
        const vv = q[0] * inv;
        if (vv < 0 || u + vv > 1) return false;
        const tt = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv;
        return tt > 1e-9;
      };
      const isIn = (x, y, z) => { let c = 0; for (let i = 0; i < tris.length; i++) if (hitX(x, y, z, tris[i])) c++; return (c & 1) === 1; };

      const PTS = [[1.035, 0.760], [1.045, 0.760], [1.055, 0.760], [1.045, 0.720], [1.045, 0.800],
                   [1.100, 0.760], [1.140, 0.760], [1.170, 0.760], [1.200, 0.760], [1.230, 0.760]];
      const L = [];
      for (const [x, z] of PTS) {
        const runs = [];
        let start = null;
        for (let y = 1.90; y <= 3.13; y += 0.005) {
          const solid = isIn(x, y, z);
          if (solid && start === null) start = y;
          if (!solid && start !== null) { runs.push([+start.toFixed(3), +(y - 0.005).toFixed(3)]); start = null; }
        }
        if (start !== null) runs.push([+start.toFixed(3), 3.13]);
        L.push(`x=${x.toFixed(3)} z=${z.toFixed(3)}  实心 y 区间: ` + (runs.length ? runs.map(r => `[${r[0]}~${r[1]}]`).join(' ') : '（全空）'));
      }
      return L.join('\n');
    });

    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
