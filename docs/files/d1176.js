/* round119_outline.js —— 摄像头在「腕部高度带」上的 10 mm 细轮廓
 * 只关心 y 2.50~3.12 / x 0.95~1.25 / z 0.62~0.92，用射线奇偶判实心，逐层打印。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9566;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_ol_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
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
          tris.push([
            p.fromBufferAttribute(pos, a).applyMatrix4(m).toArray().slice(),
            p.fromBufferAttribute(pos, bb).applyMatrix4(m).toArray().slice(),
            p.fromBufferAttribute(pos, c).applyMatrix4(m).toArray().slice(),
          ]);
        }
      });
      const hitX = (px, py, pz, t) => {
        const [A, B, C] = t;
        const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
        const det = e1[1] * (-e2[2]) + e1[2] * e2[1];
        if (Math.abs(det) < 1e-12) return false;
        const inv = 1 / det;
        const tv = [px - A[0], py - A[1], pz - A[2]];
        const u = (tv[1] * (-e2[2]) + tv[2] * e2[1]) * inv;
        if (u < 0 || u > 1) return false;
        const qx = tv[1] * e1[2] - tv[2] * e1[1];
        const vv = qx * inv;
        if (vv < 0 || u + vv > 1) return false;
        const tt = (e2[0] * qx + e2[1] * (tv[2] * e1[0] - tv[0] * e1[2]) + e2[2] * (tv[0] * e1[1] - tv[1] * e1[0])) * inv;
        return tt > 1e-9;
      };
      const isIn = (x, y, z) => { let c = 0; for (let i = 0; i < tris.length; i++) if (hitX(x, y, z, tris[i])) c++; return (c & 1) === 1; };

      const X0 = 0.95, X1 = 1.25, Z0 = 0.64, Z1 = 0.90, D = 0.01;
      const NX = Math.round((X1 - X0) / D), NZ = Math.round((Z1 - Z0) / D);
      const bands = [2.52, 2.56, 2.59, 2.61, 2.65, 2.70, 2.75, 2.80, 2.815, 2.85];
      const L = [];
      for (const y of bands) {
        let hdr = '       ';
        for (let ix = 0; ix <= NX; ix += 5) hdr += String(Math.round((X0 + ix * D) * 100)).padStart(5, ' ');
        const rows = [hdr];
        for (let iz = NZ; iz >= 0; iz--) {
          let row = String(Math.round((Z0 + iz * D) * 100)).padStart(4, ' ') + ' |';
          for (let ix = 0; ix <= NX; ix++) row += isIn(X0 + ix * D, y, Z0 + iz * D) ? '#' : '.';
          rows.push(row);
        }
        L.push(`--- y = ${y.toFixed(3)} ---\n` + rows.join('\n'));
      }
      return L.join('\n\n');
    });

    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
