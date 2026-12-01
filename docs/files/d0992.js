/* 第 114 轮 · 探测：J6 法兰底面 vs 夹爪法兰盘顶面（在 KF.toolGrip 姿态下） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9451;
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
      protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_p114_' + Date.now()),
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

      const out = {};
      const J6 = fa.rigs.J6;
      out.j6Pos = J6.getWorldPosition(new THREE.Vector3()).toArray().map(n => +n.toFixed(5));
      out.j6Scale = +J6.getWorldScale(new THREE.Vector3()).x.toFixed(6);
      // J6 局部 +z 在世界里的方向
      const zdir = new THREE.Vector3(0, 0, 1).transformDirection(J6.matrixWorld);
      out.j6Zdir = zdir.toArray().map(n => +n.toFixed(4));
      const faceAt = z => new THREE.Vector3(0, 0, z).applyMatrix4(J6.matrixWorld).toArray().map(n => +n.toFixed(5));
      out.localZ = {};
      for (const z of [0, 0.01, 0.0239, 0.03, 0.05]) out.localZ[z] = faceAt(z);

      // —— 法兰件：按世界顶点统计（半径 vs 高度）
      const fl = v.root.getObjectByName('IRB_J6_FLANGE');
      if (fl) {
        const g = fl.geometry, pos = g.attributes.position, m = fl.matrixWorld;
        const p = new THREE.Vector3();
        // 轴线：从 J6 原点沿 zdir 的锥形采样，统计每一圈半径上的最低 y
        let minY = Infinity, maxY = -Infinity;
        const rows = [];
        const cx = out.localZ[0][0], cz = out.localZ[0][2];
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(m);
          const dx = p.x - cx, dz = p.z - cz, r = Math.hypot(dx, dz);
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
          rows.push({ y: p.y, r });
        }
        out.flangeBBox = { minY: +minY.toFixed(5), maxY: +maxY.toFixed(5) };
        // 距最低面 0.4 mm 以内的顶点 → 底面半径范围
        const bot = rows.filter(a => a.y < minY + 0.0004);
        out.flangeFace = {
          y: +minY.toFixed(5), nVerts: bot.length,
          rMin: +Math.min(...bot.map(a => a.r)).toFixed(4),
          rMax: +Math.max(...bot.map(a => a.r)).toFixed(4),
        };
        // 每 0.5 mm 一层，看最大半径怎么变（判断有没有台阶/止口）
        const layers = [];
        for (let y = minY; y < maxY; y += 0.002) {
          const sel = rows.filter(a => a.y >= y && a.y < y + 0.002);
          if (sel.length) layers.push({ y: +y.toFixed(4), rMax: +Math.max(...sel.map(a => a.r)).toFixed(4) });
        }
        out.flangeLayers = layers.slice(0, 14);
      }

      // —— 夹爪静置件：顶面圆盘的圆心与半径
      const gs = v.gripSeated;
      if (gs) {
        gs.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(gs);
        out.gripBBox = { min: bb.min.toArray().map(n => +n.toFixed(5)), max: bb.max.toArray().map(n => +n.toFixed(5)) };
        // 顶面 1.5 mm 薄层里的顶点 → 圆心/半径
        const p = new THREE.Vector3(); let n = 0, sx = 0, sz = 0, topY = -Infinity;
        const pts = [];
        gs.traverse(o => {
          if (!o.isMesh) return;
          const pos = o.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
            if (p.y > topY) topY = p.y;
            pts.push([p.x, p.y, p.z]);
          }
        });
        const near = pts.filter(a => a[1] > topY - 0.0015);
        for (const a of near) { sx += a[0]; sz += a[2]; n++; }
        const ccx = sx / n, ccz = sz / n;
        let rMax = 0;
        for (const a of near) rMax = Math.max(rMax, Math.hypot(a[0] - ccx, a[2] - ccz));
        out.gripDisc = { topY: +topY.toFixed(5), cx: +ccx.toFixed(5), cz: +ccz.toFixed(5), rMax: +rMax.toFixed(5), nVerts: n };
        // 距顶面 0.5~1.2 mm 的凹坑（中心下凹）判定：中心 ±10 mm 内的顶点最低 y
        let cMinY = Infinity;
        for (const a of pts) if (Math.hypot(a[0] - ccx, a[2] - ccz) < 0.010 && a[1] > topY - 0.03) cMinY = Math.min(cMinY, a[1]);
        out.gripDisc.centerDip = +(topY - cMinY).toFixed(5);
      }
      return out;
    });
    console.log(JSON.stringify(o, null, 1));
  } catch (e) { console.error('FAIL', e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
