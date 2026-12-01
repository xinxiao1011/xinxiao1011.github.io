/* 第 114 轮 · 夹爪几何量：两爪指质心（开合轴）/ 顶板方框朝向 / 圆盘中心 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9458;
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
      protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_g2_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
    });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await new Promise(r => setTimeout(r, 800));
    const o = await pg.evaluate(() => {
      const THREE = window.__THREE, v = window.__twin, K = 1000 / 2.386016545956327;
      const gs = v.gripSeated; gs.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(gs);
      const pts = []; const p = new THREE.Vector3();
      gs.traverse(m => {
        if (!m.isMesh) return;
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          pts.push([p.x, p.y, p.z]);
        }
      });
      // 爪指区：最低点以上 70 mm 之内
      const low = pts.filter(a => a[1] < bb.min.y + 70 / K);
      // k-means k=2（沿 x/z 平面）
      let c1 = [Math.min(...low.map(a => a[0])), Math.min(...low.map(a => a[2]))];
      let c2 = [Math.max(...low.map(a => a[0])), Math.max(...low.map(a => a[2]))];
      for (let it = 0; it < 40; it++) {
        const g1 = [], g2 = [];
        for (const a of low) {
          const d1 = (a[0] - c1[0]) ** 2 + (a[2] - c1[1]) ** 2;
          const d2 = (a[0] - c2[0]) ** 2 + (a[2] - c2[1]) ** 2;
          (d1 < d2 ? g1 : g2).push(a);
        }
        const mean = g => [g.reduce((s, a) => s + a[0], 0) / g.length, g.reduce((s, a) => s + a[2], 0) / g.length];
        c1 = mean(g1); c2 = mean(g2);
      }
      const dx = c2[0] - c1[0], dz = c2[1] - c1[1];
      // 顶板：距顶 8 mm 内的顶点，取 x/z 极值 → 方框朝向
      const topPts = pts.filter(a => a[1] > bb.max.y - 12 / K);
      return {
        bbox: { min: bb.min.toArray().map(n => +n.toFixed(4)), max: bb.max.toArray().map(n => +n.toFixed(4)) },
        fingerC: [[+(c1[0]).toFixed(4), +(c1[1]).toFixed(4)], [+(c2[0]).toFixed(4), +(c2[1]).toFixed(4)]],
        jawAxis: [+(dx * K / 2.386016545956327).toFixed(1), +(dz * K / 2.386016545956327).toFixed(1)],
        jawAxisAng: +(Math.atan2(dz, dx) * 180 / Math.PI).toFixed(1),
        jawGapMM: +(Math.hypot(dx, dz) * K).toFixed(1),
        topX: [+(Math.min(...topPts.map(a => a[0]))).toFixed(4), +(Math.max(...topPts.map(a => a[0]))).toFixed(4)],
        topZ: [+(Math.min(...topPts.map(a => a[2]))).toFixed(4), +(Math.max(...topPts.map(a => a[2]))).toFixed(4)],
      };
    });
    console.log(JSON.stringify(o, null, 1));
  } catch (e) { console.error('FAIL', e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
