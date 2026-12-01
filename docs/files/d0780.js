// 针对「盒子台最右格（用户视角）」重新解算夹取关键帧 IK
// 用固定夹取高度 + 数值搜索 (j1,j2,j3)，j5 保持工具竖直向下
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9209, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9209/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => { const v = window.__twin; v.setAnimationPlaying(false); if (v.mixer) v.mixer.setTime(0); });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, L = [], f = n => (+n).toFixed(4);
    const rigs = {}; for (let i = 1; i <= 6; i++) rigs['J' + i] = v.root.getObjectByName('RIG_J' + i);
    const tip1 = v.root.getObjectByName('补_夹爪_爪头1'), tipm = v.root.getObjectByName('补_夹爪_爪头-1');
    const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
    function setJoints(j1, j2, j3, j5) {
      rigs.J1.quaternion.setFromAxisAngle(Y, j1);
      rigs.J2.quaternion.setFromAxisAngle(X, j2);
      rigs.J3.quaternion.setFromAxisAngle(X, j3);
      rigs.J5.quaternion.setFromAxisAngle(X, j5);
      rigs.J4.quaternion.setFromAxisAngle(Z, 0);
      rigs.J6.quaternion.setFromAxisAngle(Z, 0);
      v.root.updateMatrixWorld(true);
    }
    function gripPoint() {
      const c1 = new THREE.Box3().setFromObject(tip1).getCenter(new THREE.Vector3());
      const c2 = new THREE.Box3().setFromObject(tipm).getCenter(new THREE.Vector3());
      return c1.add(c2).multiplyScalar(0.5);
    }
    function ik(target, label, seed) {
      let best = { cost: Infinity };
      const N1 = 160, N2 = 60, N3 = 60;
      for (let a = 0; a < N1; a++) {
        const j1 = -Math.PI + a / N1 * 2 * Math.PI;
        for (let bb = 0; bb < N2; bb++) {
          const j2 = -1.8 + bb / N2 * 3.6;
          for (let cc = 0; cc < N3; cc++) {
            const j3 = -1.8 + cc / N3 * 3.6;
            setJoints(j1, j2, j3, Math.PI / 2 - j2 - j3);
            const g = gripPoint();
            const d2 = (g.x - target[0]) ** 2 + (g.y - target[1]) ** 2 + (g.z - target[2]) ** 2;
            if (d2 < best.cost) best = { cost: d2, j1, j2, j3 };
          }
        }
      }
      for (let it = 0; it < 4; it++) {
        const step = [0.05, 0.02, 0.008, 0.003][it];
        for (const d1 of [-step, 0, step]) for (const d2 of [-step, 0, step]) for (const d3 of [-step, 0, step]) {
          const j1 = best.j1 + d1, j2 = best.j2 + d2, j3 = best.j3 + d3;
          setJoints(j1, j2, j3, Math.PI / 2 - j2 - j3);
          const g = gripPoint();
          const dd = (g.x - target[0]) ** 2 + (g.y - target[1]) ** 2 + (g.z - target[2]) ** 2;
          if (dd < best.cost) best = { cost: dd, j1, j2, j3 };
        }
      }
      const j5 = Math.PI / 2 - best.j2 - best.j3;
      setJoints(best.j1, best.j2, best.j3, j5);
      const g = gripPoint();
      L.push(`${label} err=${Math.sqrt(best.cost).toFixed(4)} j1=${f(best.j1)} j2=${f(best.j2)} j3=${f(best.j3)} j5=${f(j5)}`);
      L.push(`   grip=(${f(g.x)},${f(g.y)},${f(g.z)}) target=(${f(target[0])},${f(target[1])},${f(target[2])})`);
      return { j1: best.j1, j2: best.j2, j3: best.j3, j5 };
    }
    // 【第 65 轮】盒子改为「站在格口上沿」：第三格盒底 2.1823（凸台顶），盒心 2.2408
    const SEAT = 2.1823, BOXH = 0.117, cz2 = -1.2356;
    const cy = SEAT + BOXH / 2;          // 2.2408
    L.push('--- 第三格 x=-0.0802 站姿盒心 y=' + f(cy) + ' ---');
    ik([-0.0802, cy, cz2], 'GRIP  ');
    ik([-0.0802, cy + 0.28, cz2], 'ABOVE ');
    L.push('--- 参照：旧沉槽高度 y=2.1311 ---');
    ik([-0.0802, 2.1311, cz2], 'OLDGRIP');
    // 盒体尺寸实测
    const fb = v.scene.getObjectByName('FLOW_BOX');
    if (fb) { const bb = new THREE.Box3().setFromObject(fb); L.push('FLOW_BOX size=(' + f(bb.max.x - bb.min.x) + ',' + f(bb.max.y - bb.min.y) + ',' + f(bb.max.z - bb.min.z) + ')'); }
    // 机器人基座位置
    const j1o = rigs.J1; const p1 = new THREE.Vector3(); j1o.getWorldPosition(p1);
    L.push('RIG_J1 world=(' + f(p1.x) + ',' + f(p1.y) + ',' + f(p1.z) + ')');
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
