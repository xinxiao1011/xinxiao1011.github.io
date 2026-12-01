// 精确诊断：夹爪（FLOW_TOOL 各件）与盒子在三个夹持姿态下的真实穿插深度。
// 用「盒体 OBB + 零件 8 角点」判定，输出每个角点相对盒面 6 个面的入深。
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});

const POSES = {
  src:  { j1: 2.7667, j2: 0.3837, j3: 0.7631, j5: 0.4239 },
  belt: { j1: 0.8904, j2: 0.9650, j3: -0.2787, j5: 0.8845 },
  fix:  { j1: 1.0483, j2: 0.4472, j3: 0.7353, j5: 0.3883 },
};

(async () => {
  await new Promise(r => server.listen(9231, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9231/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));

  for (const [tag, pose] of Object.entries(POSES)) {
    const out = await pg.evaluate((pose) => {
      const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
      const f = (x, n = 4) => (+x).toFixed(n);
      const L = [];

      // 摆姿态：工具已挂 + 夹紧 + 盒子跟随
      fa.setToolMounted(true);
      fa.setPose(pose);
      fa.setGrip(1);
      const gp = fa.gripPoint();
      fa.box.visible = true;
      fa.box.position.copy(gp); fa.box.position.y -= fa.positions.gripDrop;
      fa.box.quaternion.identity();
      v.scene.updateMatrixWorld(true);

      // --- 工具在世界里的朝向 ---
      const m = fa.tool.matrixWorld.clone();
      const ex = new THREE.Vector3().setFromMatrixColumn(m, 0).normalize();
      const ey = new THREE.Vector3().setFromMatrixColumn(m, 1).normalize();
      const ez = new THREE.Vector3().setFromMatrixColumn(m, 2).normalize();
      const yaw = Math.atan2(-ez.x, ex.x) * 180 / Math.PI; // 工具 x 轴在 XZ 面内的方位角
      const yawX = Math.atan2(ex.z, ex.x) * 180 / Math.PI;
      L.push(`j1=${f(pose.j1)}  J6=${f(pose.j1)}`);
      L.push(`工具轴 ex=(${f(ex.x,3)},${f(ex.y,3)},${f(ex.z,3)})  ez=(${f(ez.x,3)},${f(ez.y,3)},${f(ez.z,3)})`);
      L.push(`工具 x 轴方位角 = ${f(yawX,2)}°   （盒子 0°）`);

      // --- 盒体 OBB（盒子无旋转，世界轴对齐；尺寸从实际几何量） ---
      const bp = fa.box.position.clone();
      const bbb = new THREE.Box3().setFromObject(fa.box);
      const HX = (bbb.max.x - bbb.min.x) / 2;
      const HZ = (bbb.max.z - bbb.min.z) / 2;
      const Y0 = bbb.min.y - bp.y, Y1 = bbb.max.y - bp.y;
      L.push(`盒子中心=(${f(bp.x)},${f(bp.y)},${f(bp.z)})  半宽 ${f(HX * 1000, 1)} / 半深 ${f(HZ * 1000, 1)} / 总高 ${f((Y1 - Y0) * 1000, 1)} mm  x[${f(bp.x - HX)},${f(bp.x + HX)}] z[${f(bp.z - HZ)},${f(bp.z + HZ)}] y[${f(bbb.min.y)},${f(bbb.max.y)}]`);

      // --- 各零件角点 vs 盒体 ---
      const parts = [];
      fa.tool.traverse(o => {
        if (!o.isMesh || !o.visible) return;
        o.geometry.computeBoundingBox();
        const bb = o.geometry.boundingBox;
        const corners = [];
        for (const ix of [0, 1]) for (const iy of [0, 1]) for (const iz of [0, 1]) {
          corners.push(new THREE.Vector3(
            ix ? bb.max.x : bb.min.x, iy ? bb.max.y : bb.min.y, iz ? bb.max.z : bb.min.z
          ).applyMatrix4(o.matrixWorld));
        }
        let deepest = 0, cnt = 0, wmin = null, wmax = null;
        for (const c of corners) {
          const lx = c.x - bp.x, ly = c.y - bp.y, lz = c.z - bp.z;
          const d = [lx + HX, HX - lx, lz + HZ, HZ - lz, ly - Y0, Y1 - ly];
          if (d.every(t => t > 0)) {
            cnt++;
            deepest = Math.max(deepest, Math.min(...d));
            if (!wmin) { wmin = c.clone(); wmax = c.clone(); }
            else { wmin.min(c); wmax.max(c); }
          }
        }
        const pr = o.geometry.parameters || {};
        const dim = pr.width ? `${Math.round(pr.width * 1000)}x${Math.round(pr.height * 1000)}x${Math.round(pr.depth * 1000)}` : '?';
        parts.push({ name: (o.name || o.parent.name) + '[' + dim + ']', cnt, deepest, wmin, wmax, corners });
      });

      let anyBad = false;
      for (const p of parts) {
        if (p.cnt > 0) {
          anyBad = true;
          L.push(`  ✗ ${p.name.padEnd(20)} 角点入盒 ${p.cnt}/8  最深 ${f(p.deepest * 1000, 2)} mm`);
        }
      }
      if (!anyBad) L.push('  ✓ 所有零件 8 角点都在盒外');

      // --- 夹板内表面到盒心的距离（沿工具 x 轴） ---
      const plates = parts.filter(p => /FLOW_TOOL_JAW/.test(p.name));
      for (const pl of plates) {
        const cs = pl.corners.map(c => c.clone().sub(bp).dot(ex));
        L.push(`  ${pl.name}: 沿工具x轴 [${f(Math.min(...cs) * 1000, 1)}, ${f(Math.max(...cs) * 1000, 1)}] mm  （盒半宽 55）`);
      }

      // --- 最低点 vs 支撑面 ---
      let low = Infinity, lowName = '';
      fa.tool.traverse(o => {
        if (!o.isMesh || !o.visible) return;
        o.geometry.computeBoundingBox();
        const bb = o.geometry.boundingBox;
        for (const ix of [0, 1]) for (const iy of [0, 1]) for (const iz of [0, 1]) {
          const c = new THREE.Vector3(ix ? bb.max.x : bb.min.x, iy ? bb.max.y : bb.min.y, iz ? bb.max.z : bb.min.z).applyMatrix4(o.matrixWorld);
          if (c.y < low) { low = c.y; lowName = o.name || o.parent.name; }
        }
      });
      const seats = fa.positions.seat;
      L.push(`  工具最低点 y=${f(low)} (${lowName})  盒底 y=${f(bp.y + Y0)}`);
      L.push(`  支撑面 SRC=${f(seats.SRC)} BELT=${f(seats.BELT)} FIX=${f(seats.FIX)}`);
      return L.join('\n');
    }, pose);

    console.log(`\n================ ${tag} ================`);
    console.log(out);
  }

  await b.close(); server.close();
})();
