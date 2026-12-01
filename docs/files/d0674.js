/* 第 114 轮 · 姿态测量：J6 法兰的 X 轴朝向 / 夹爪爪指分离方向 / 原配气爪爪头方向 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9454;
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
      protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_p114d_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
    });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await new Promise(r => setTimeout(r, 900));
    const o = await pg.evaluate(() => {
      const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
      const YAX = new THREE.Vector3(0, 1, 0), XAX = new THREE.Vector3(1, 0, 0), ZAX = new THREE.Vector3(0, 0, 1);
      const setP = p => {
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, p.j1);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, p.j2);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, p.j3);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, p.j5);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, p.j1);
        v.root.updateMatrixWorld(true);
      };
      setP({ j1: 0.1721, j2: 0.8640, j3: 0.3030, j5: 0.4038 });
      const J6 = fa.rigs.J6;
      const xa = new THREE.Vector3(1, 0, 0).transformDirection(J6.matrixWorld);
      const ya = new THREE.Vector3(0, 1, 0).transformDirection(J6.matrixWorld);
      const ang = vec => +(Math.atan2(vec.z, vec.x) * 180 / Math.PI).toFixed(2);

      // 夹爪静置件：爪指区（最低 25 mm）顶点的分离方向（PCA 主轴）
      const gs = v.gripSeated; gs.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(gs);
      const pts = [];
      const p = new THREE.Vector3();
      gs.traverse(m => {
        if (!m.isMesh) return;
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          if (p.y < bb.min.y + 0.06) pts.push([p.x, p.z]);
        }
      });
      let mx = 0, mz = 0;
      for (const a of pts) { mx += a[0]; mz += a[1]; }
      mx /= pts.length; mz /= pts.length;
      let sxx = 0, sxz = 0, szz = 0;
      for (const a of pts) { const dx = a[0] - mx, dz = a[1] - mz; sxx += dx * dx; sxz += dx * dz; szz += dz * dz; }
      const th = 0.5 * Math.atan2(2 * sxz, sxx - szz);
      // 两个方向：主轴 / 次轴，取「两团分离」的那个用极值点判断
      const ux = Math.cos(th), uz = Math.sin(th);
      let mn = 1e9, mxv = -1e9;
      for (const a of pts) { const t = (a[0] - mx) * ux + (a[1] - mz) * uz; mn = Math.min(mn, t); mxv = Math.max(mxv, t); }
      const spread1 = mxv - mn;
      const vx = -uz, vz = ux;
      mn = 1e9; mxv = -1e9;
      for (const a of pts) { const t = (a[0] - mx) * vx + (a[1] - mz) * vz; mn = Math.min(mn, t); mxv = Math.max(mxv, t); }
      const spread2 = mxv - mn;
      const jaw = spread1 > spread2 ? [ux, uz] : [vx, vz];

      // 原配气爪爪头方向（世界）
      const c1 = new THREE.Box3().setFromObject(fa.tip1).getCenter(new THREE.Vector3());
      const c0 = new THREE.Box3().setFromObject(fa.tipm).getCenter(new THREE.Vector3());
      const sep = c1.clone().sub(c0);
      const gp = fa.gripPoint();

      return {
        flangeX: xa.toArray().map(n => +n.toFixed(3)), flangeXang: ang(xa),
        flangeY: ya.toArray().map(n => +n.toFixed(3)),
        gripJawDir: [+jaw[0].toFixed(3), +jaw[1].toFixed(3)], gripJawAng: ang({ x: jaw[0], z: jaw[1] }),
        gripJawSpreadMM: +(Math.max(spread1, spread2) * 1000 / 2.386016545956327).toFixed(1),
        ghostJawSep: sep.toArray().map(n => +n.toFixed(4)), ghostJawAng: ang(sep),
        gripPoint: gp.toArray().map(n => +n.toFixed(4)),
        gripPointRelFlange: [(gp.x - J6.getWorldPosition(new THREE.Vector3()).x) * 419.1, (gp.y - 2.15756) * 419.1, (gp.z - 0.9552) * 419.1].map(n => +n.toFixed(1)),
      };
    });
    console.log(JSON.stringify(o, null, 1));
  } catch (e) { console.error('FAIL', e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
