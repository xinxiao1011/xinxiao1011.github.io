/* 第 114 轮 · 径向剖面：机器人法兰底面 / 夹爪法兰盘顶面 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9452;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
      protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_p114b_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
    });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await new Promise(r => setTimeout(r, 900));
    const o = await pg.evaluate(() => {
      const THREE = window.__THREE, v = window.__twin;
      const K = 1000 / 2.386016545956327;   // 世界 → mm
      const out = {};

      // ---- 机器人法兰：J6 局部坐标系里的径向剖面（R: 落点的 J6 姿态由 app 当前待机决定，不重要，
      //      这里取 flange 网格自身的局部 → 世界，再投影到「过 J6 原点、沿工具轴的圆柱系」）
      const J6 = v.flowAction.rigs.J6;
      J6.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(J6.matrixWorld).invert();
      const fl = v.root.getObjectByName('IRB_J6_FLANGE');
      const prof = new Map();
      const p = new THREE.Vector3();
      const pos = fl.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(fl.matrixWorld).applyMatrix4(inv);
        // J6 局部：z 沿工具轴（+z = 向下 = 远离腕部），r = hypot(x,y)
        const r = Math.hypot(p.x, p.y) * K, z = p.z * K;   // mm，z 越大越靠工具端
        const bin = Math.floor(r / 2) * 2;
        const cur = prof.get(bin) || { zMax: -1e9, zMin: 1e9 };
        cur.zMax = Math.max(cur.zMax, z); cur.zMin = Math.min(cur.zMin, z);
        prof.set(bin, cur);
      }
      out.flangeRmm = [...prof.entries()].sort((a, c) => a[0] - c[0])
        .map(([r, a]) => [r, +a.zMin.toFixed(2), +a.zMax.toFixed(2)]);

      // ---- 夹爪法兰盘：世界系径向剖面（圆心 = 顶面顶点质心）
      const gs = v.gripSeated;
      gs.updateMatrixWorld(true);
      const pts = [];
      gs.traverse(o2 => {
        if (!o2.isMesh) return;
        const pp = o2.geometry.attributes.position;
        for (let i = 0; i < pp.count; i++) {
          p.fromBufferAttribute(pp, i).applyMatrix4(o2.matrixWorld);
          pts.push([p.x * 1000, p.y * 1000, p.z * 1000]);
        }
      });
      let topY = -1e9; for (const a of pts) topY = Math.max(topY, a[1]);
      const near = pts.filter(a => a[1] > topY - 0.2);
      let sx = 0, sz = 0; for (const a of near) { sx += a[0]; sz += a[2]; }
      const cx = sx / near.length, cz = sz / near.length;
      const pr = new Map();
      for (const a of pts) {
        if (Math.abs(a[1] - topY) > 6) continue;              // 只看盘顶附近 6 mm
        const r = Math.hypot(a[0] - cx, a[2] - cz);
        const bin = Math.floor(r / 2) * 2;
        const cur = pr.get(bin) || { yMax: -1e9, yMin: 1e9 };
        cur.yMax = Math.max(cur.yMax, a[1]); cur.yMin = Math.min(cur.yMin, a[1]);
        pr.set(bin, cur);
      }
      out.gripRmm = [...pr.entries()].sort((a, c) => a[0] - c[0])
        .map(([r, a]) => [r, +(a.yMax - topY).toFixed(2), +(a.yMin - topY).toFixed(2)]);
      out.gripTopY = +(topY / 1000).toFixed(5);
      out.gripC = [+(cx / 1000).toFixed(5), +(cz / 1000).toFixed(5)];
      return out;
    });
    console.log('flange r(mm) -> zMin..zMax (mm, + = 朝工具端/下方)');
    for (const r of o.flangeRmm) console.log('  r=' + String(r[0]).padStart(4) + '  ' + String(r[1]).padStart(8) + ' .. ' + String(r[2]).padStart(8));
    console.log('\ngrip disc  r(mm) -> dyMax..dyMin (mm, 相对盘顶)');
    for (const r of o.gripRmm) console.log('  r=' + String(r[0]).padStart(4) + '  ' + String(r[1]).padStart(8) + ' .. ' + String(r[2]).padStart(8));
    console.log('\ngripTopY', o.gripTopY, 'center', o.gripC);
  } catch (e) { console.error('FAIL', e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
