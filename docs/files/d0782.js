// 数值 IK：统一流程「吸取夹爪→夹盒子→放传送带→识别→放固定台」全关键帧求解
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9203, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9203/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => { const v = window.__twin; v.setAnimationPlaying(false); if (v.mixer) v.mixer.setTime(0); });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE;
    const v = window.__twin;
    const L = [];
    const f = n => (+n).toFixed(4);
    const AX = { X: new THREE.Vector3(1,0,0), Y: new THREE.Vector3(0,1,0), Z: new THREE.Vector3(0,0,1) };
    const rigs = {};
    for (let i = 1; i <= 6; i++) rigs['J'+i] = v.root.getObjectByName('RIG_J'+i);
    const tip1 = v.root.getObjectByName('补_夹爪_爪头1');
    const tipm = v.root.getObjectByName('补_夹爪_爪头-1');

    function setJoints(j1,j2,j3,j5,j4=0,j6=0) {
      rigs.J1.quaternion.setFromAxisAngle(AX.Y, j1);
      rigs.J2.quaternion.setFromAxisAngle(AX.X, j2);
      rigs.J3.quaternion.setFromAxisAngle(AX.X, j3);
      rigs.J5.quaternion.setFromAxisAngle(AX.X, j5);
      rigs.J4.quaternion.setFromAxisAngle(AX.Z, j4);
      rigs.J6.quaternion.setFromAxisAngle(AX.Z, j6);
      v.root.updateMatrixWorld(true);
    }
    function gripPoint() {
      const c1 = new THREE.Box3().setFromObject(tip1).getCenter(new THREE.Vector3());
      const c2 = new THREE.Box3().setFromObject(tipm).getCenter(new THREE.Vector3());
      return c1.add(c2).multiplyScalar(0.5);
    }
    function ik(target, label) {
      let best = { cost: Infinity };
      const N1 = 120, N2 = 50, N3 = 50;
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
      const j5 = Math.PI/2 - best.j2 - best.j3;
      setJoints(best.j1, best.j2, best.j3, j5);
      const g = gripPoint();
      L.push(`${label} err=${Math.sqrt(best.cost).toFixed(4)} j1=${f(best.j1)} j2=${f(best.j2)} j3=${f(best.j3)} j5=${f(j5)}`);
      L.push(`  grip=(${f(g.x)},${f(g.y)},${f(g.z)}) target=(${f(target[0])},${f(target[1])},${f(target[2])})`);
      return { j1:best.j1, j2:best.j2, j3:best.j3, j5 };
    }

    L.push('=== 统一流程 IK 目标点 ===');
    // 盒子半高（body 0.117 中心在 group 原点，半高 0.0585 到 body 底）
    const boxHalf = 0.0585;

    // 1. 末端放置台（工装01）吸取夹爪：顶面 y=2.1275，中心 xz=(-0.509,0.867)
    //    夹持点(指尖)要到达台面上方，法兰(在指尖上方0.289)对准放置位
    //    吸取位：指尖在台面上方约 0.06（夹爪本体底贴台面）
    const toolTopY = 2.1275;
    const toolGripY = toolTopY + 0.03;   // 指尖略高于台面，夹爪本体底贴台
    const tool = [-0.509, toolGripY, 0.867];
    const toolAbove = [-0.509, toolGripY + 0.30, 0.867];

    // 2. 盒子台最右盒子 工装143 center(0.1107,2.1728,-1.2356)，盒底贴槽面，盒心抬高半盒
    const slotTopY = 2.1823;
    const src = [0.1107, slotTopY + boxHalf, -1.2356];
    const srcAbove = [0.1107, slotTopY + boxHalf + 0.28, -1.2356];

    // 3. 传送带（摄像头工装67正下方 x=0.961,z=0.760），带面顶 y=2.0071
    const beltTopY = 2.0071;
    const belt = [0.961, beltTopY + boxHalf, 0.760];
    const beltAbove = [0.961, beltTopY + boxHalf + 0.28, 0.760];

    // 4. 固定台（工装45）内腔底面 y=1.966
    const fix = [0.4165, 1.966 + boxHalf, 0.1233];
    const fixAbove = [0.4165, 1.966 + boxHalf + 0.28, 0.1233];

    const P = {};
    P.tool_above = ik(toolAbove, 'TOOL_ABOVE');
    P.tool_grip  = ik(tool,      'TOOL_GRIP ');
    P.src_above  = ik(srcAbove,  'SRC_ABOVE ');
    P.src_grip   = ik(src,       'SRC_GRIP  ');
    P.belt_above = ik(beltAbove, 'BELT_ABOVE');
    P.belt_grip  = ik(belt,      'BELT_GRIP ');
    P.fix_above  = ik(fixAbove,  'FIX_ABOVE ');
    P.fix_grip   = ik(fix,       'FIX_GRIP  ');

    L.push('=== KEYFRAMES JSON ===');
    const kf = {
      rest: { j1:0.2098, j2:-0.2738, j3:0.6670, j5:1.1776 },
      tool_above:{ j1:P.tool_above.j1, j2:P.tool_above.j2, j3:P.tool_above.j3, j5:P.tool_above.j5 },
      tool_grip: { j1:P.tool_grip.j1,  j2:P.tool_grip.j2,  j3:P.tool_grip.j3,  j5:P.tool_grip.j5 },
      src_above: { j1:P.src_above.j1,  j2:P.src_above.j2,  j3:P.src_above.j3,  j5:P.src_above.j5 },
      src_grip:  { j1:P.src_grip.j1,   j2:P.src_grip.j2,   j3:P.src_grip.j3,   j5:P.src_grip.j5 },
      belt_above:{ j1:P.belt_above.j1, j2:P.belt_above.j2, j3:P.belt_above.j3, j5:P.belt_above.j5 },
      belt_grip: { j1:P.belt_grip.j1,  j2:P.belt_grip.j2,  j3:P.belt_grip.j3,  j5:P.belt_grip.j5 },
      fix_above: { j1:P.fix_above.j1,  j2:P.fix_above.j2,  j3:P.fix_above.j3,  j5:P.fix_above.j5 },
      fix_grip:  { j1:P.fix_grip.j1,   j2:P.fix_grip.j2,   j3:P.fix_grip.j3,   j5:P.fix_grip.j5 },
    };
    L.push(JSON.stringify(kf, null, 0));
    L.push('=== TARGETS ===');
    L.push('TOOL='+JSON.stringify(tool));
    L.push('SRC='+JSON.stringify(src));
    L.push('BELT='+JSON.stringify(belt));
    L.push('FIX='+JSON.stringify(fix));

    return L.join('\n');
  });
  fs.writeFileSync(path.join(ROOT, '_checks/ik_flow.txt'), out);
  console.log(out);
  await b.close(); server.close();
})();
