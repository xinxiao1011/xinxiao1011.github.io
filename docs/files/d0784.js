// 数值 IK：用场景图做正运动学，求机械臂到达目标点的关节角（J1 yaw + J2/J3 2R + J5 保夹爪朝下）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9178, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9178/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => { const v = window.__twin; v.setAnimationPlaying(false); if (v.mixer) v.mixer.setTime(0); });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE;
    const v = window.__twin;
    const L = [];
    const f = n => (+n).toFixed(4);
    const AX = { X: new THREE.Vector3(1,0,0), Y: new THREE.Vector3(0,1,0), Z: new THREE.Vector3(0,0,1) };

    // 关节节点与基准位姿（动画 t=0 静止位姿）
    const rigs = {};
    for (let i = 1; i <= 6; i++) rigs['J'+i] = v.root.getObjectByName('RIG_J'+i);
    const tip1 = v.root.getObjectByName('补_夹爪_爪头1');
    const tipm = v.root.getObjectByName('补_夹爪_爪头-1');
    const body = v.root.getObjectByName('补_夹爪_蓝色本体');

    // 设置关节角并更新世界矩阵
    function setJoints(j1,j2,j3,j5,j4=0,j6=0) {
      rigs.J1.quaternion.setFromAxisAngle(AX.Y, j1);
      rigs.J2.quaternion.setFromAxisAngle(AX.X, j2);
      rigs.J3.quaternion.setFromAxisAngle(AX.X, j3);
      rigs.J5.quaternion.setFromAxisAngle(AX.X, j5);
      rigs.J4.quaternion.setFromAxisAngle(AX.Z, j4);
      rigs.J6.quaternion.setFromAxisAngle(AX.Z, j6);
      v.root.updateMatrixWorld(true);
    }
    // 夹持点 = 两个指尖（爪头1 / 爪头-1）包围盒中心的中点，精确且不依赖局部朝向
    function gripPoint() {
      const c1 = new THREE.Box3().setFromObject(tip1).getCenter(new THREE.Vector3());
      const c2 = new THREE.Box3().setFromObject(tipm).getCenter(new THREE.Vector3());
      return c1.add(c2).multiplyScalar(0.5);
    }
    function bodyPoint() {
      return new THREE.Box3().setFromObject(body).getCenter(new THREE.Vector3());
    }

    // 验证：先取真静止位姿（mixer t=0）的指尖中点，再比较 setJoints 复现
    L.push('TRUE-REST grip=' + [gripPoint().x, gripPoint().y, gripPoint().z].map(f).join(','));
    setJoints(0.2098, -0.2738, 0.6670, 1.1776);
    L.push('SETJ  REST grip=' + [gripPoint().x, gripPoint().y, gripPoint().z].map(f).join(','));
    const restGrip = gripPoint();

    // 数值 IK：对给定目标 grip 点，优化 j1,j2,j3（j5 = π/2 - j2 - j3 保夹爪朝下）
    function ik(target, label) {
      let best = { cost: Infinity };
      // 粗扫：j1 全局，j2/j3 在常见范围
      const N1 = 90, N2 = 45, N3 = 45;
      for (let a = 0; a < N1; a++) {
        const j1 = -Math.PI + a / N1 * 2 * Math.PI;
        for (let bb = 0; bb < N2; bb++) {
          const j2 = -1.8 + bb / N2 * 3.6;
          for (let cc = 0; cc < N3; cc++) {
            const j3 = -1.8 + cc / N3 * 3.6;
            setJoints(j1, j2, j3, Math.PI/2 - j2 - j3);
            const g = gripPoint();
            const d2 = (g.x-target[0])**2 + (g.y-target[1])**2 + (g.z-target[2])**2;
            if (d2 < best.cost) best = { cost: d2, j1, j2, j3 };
          }
        }
      }
      // 局部细化
      for (let it = 0; it < 3; it++) {
        const step = [0.06, 0.03, 0.015][it];
        for (const dj1 of [-step,0,step]) for (const dj2 of [-step,0,step]) for (const dj3 of [-step,0,step]) {
          const j1 = best.j1+dj1, j2 = best.j2+dj2, j3 = best.j3+dj3;
          setJoints(j1, j2, j3, Math.PI/2 - j2 - j3);
          const g = gripPoint();
          const d2 = (g.x-target[0])**2 + (g.y-target[1])**2 + (g.z-target[2])**2;
          if (d2 < best.cost) best = { cost: d2, j1, j2, j3 };
        }
      }
      setJoints(best.j1, best.j2, best.j3, Math.PI/2 - best.j2 - best.j3);
      const g = gripPoint();
      L.push(`${label}  err=${Math.sqrt(best.cost).toFixed(4)}  j1=${f(best.j1)} j2=${f(best.j2)} j3=${f(best.j3)} j5=${f(Math.PI/2-best.j2-best.j3)}`);
      L.push(`   grip=(${f(g.x)},${f(g.y)},${f(g.z)})  target=(${f(target[0])},${f(target[1])},${f(target[2])})`);
      return { j1:best.j1, j2:best.j2, j3:best.j3, j5:Math.PI/2-best.j2-best.j3, grip:[g.x,g.y,g.z] };
    }

    L.push('=== IK targets ===');
    // 抓取：盒子在传送带上 center(0.91, 2.067, 0.0525)，夹持点=盒心，上方抬高为预抓
    const boxC = [0.9099, 2.0673, 0.0525];
    const pick_above = [0.9099, 2.0673 + 0.22, 0.0525];
    const pick_grip  = [0.9099, 2.0673, 0.0525];
    // 放置：盒子台盒位 工装143 center(0.1107, 2.1728, -1.2356)，盒放上去后盒心 y = 槽顶+半盒高
    const slot = [0.1107, 2.1728, -1.2356];
    const place_above = [0.1107, 2.1728 + 0.26, -1.2356];
    const place_grip  = [0.1107, 2.1728 + 0.06, -1.2356]; // 盒底贴近槽面

    const P = {};
    P.pick_above = ik(pick_above, 'PICK_ABOVE');
    P.pick_grip  = ik(pick_grip,  'PICK_GRIP ');
    P.place_above= ik(place_above,'PLACE_ABOVE');
    P.place_grip = ik(place_grip, 'PLACE_GRIP ');

    // 输出可复制的关键帧 JSON
    L.push('=== KEYFRAMES JSON ===');
    const kf = {
      rest: { j1:0.2098, j2:-0.2738, j3:0.6670, j5:1.1776 },
      pick_above: { j1:P.pick_above.j1, j2:P.pick_above.j2, j3:P.pick_above.j3, j5:P.pick_above.j5 },
      pick_grip:  { j1:P.pick_grip.j1,  j2:P.pick_grip.j2,  j3:P.pick_grip.j3,  j5:P.pick_grip.j5 },
      place_above:{ j1:P.place_above.j1,j2:P.place_above.j2,j3:P.place_above.j3,j5:P.place_above.j5 },
      place_grip: { j1:P.place_grip.j1, j2:P.place_grip.j2, j3:P.place_grip.j3, j5:P.place_grip.j5 },
    };
    L.push(JSON.stringify(kf));

    return L.join('\n');
  });
  fs.writeFileSync(path.join(ROOT, '_checks/ik.txt'), out);
  console.log(out);
  await b.close(); server.close();
})();
