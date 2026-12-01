/* 流程九全链自检（第 91 轮）
 * 逐帧跑完流程九（stage 8），检查：
 *   ① 盒子进槽：盒前沿不超过横挡内壁 z 1.5685、盒侧不出槽宽 x 0.856~0.976；
 *   ② 盒底始终不低于带面 2.0088；提起后盒底要高于碰撞块顶面 2.0184
 *   ③ 白爪下降过程中爪底始终高于碰撞块顶面（不啃槽壁）
 *   ④ 落盒后盒底 = 传送带二带面 2.0364；盒子回到轴对正（rotY 0）
 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1200, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 500));

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, a = v.flowAction, L = [];
    const f = n => (+n).toFixed(4);
    a.trigger();
    let guard = 0;
    while (a.active && !(a.stage === 8) && guard < 30000) { a.update(1 / 60); guard++; }
    L.push('进入流程九，guard=' + guard);

    // 碰撞块几何常数（probe_bumper_shape.js 实测）
    const SLOT = { x0: 0.856, x1: 0.976, wall: 1.5685, top: 2.0184, belt: 2.0088 };
    let frames = 0, worst = { front: -9, side: 0, boxLow: 9, jawLow: 9 }, bad = [];
    let lastSeg = -1;
    const boxBB = new THREE.Box3(), jawBB = new THREE.Box3();
    while (a.active && a.stage === 8 && frames < 2000) {
      a.update(1 / 60); frames++;
      if (frames % 2) continue;
      boxBB.setFromObject(a.box);
      jawBB.setFromObject(v.unloadArm.meshes.pla);
      // ① 进槽：只统计盒子还在碰撞块范围内（盒前沿 z < 1.60）的时段
      const inSlotZ = boxBB.min.z > 1.3459;                       // 盒子已进碰撞块范围
      const inNarrow = boxBB.min.z >= 1.50;                       // 全在 120 mm 等宽段
      if (inSlotZ && boxBB.min.y < SLOT.top - 0.001) {
        if (boxBB.max.z - SLOT.wall > worst.front) { worst.front = boxBB.max.z - SLOT.wall; worst.frontSeg = a.seg + ':' + frames; }
        if (inNarrow && (boxBB.min.x < SLOT.x0 - 0.002 || boxBB.max.x > SLOT.x1 + 0.002)) {
          if (Math.max(SLOT.x0 - boxBB.min.x, boxBB.max.x - SLOT.x1) > worst.side) { worst.side = Math.max(SLOT.x0 - boxBB.min.x, boxBB.max.x - SLOT.x1); worst.sideSeg = a.seg + ':' + frames; }
        }
        worst.boxLow = Math.min(worst.boxLow, boxBB.min.y - SLOT.belt);
      }
      // ③ 爪底 vs 碰撞块顶：只要爪的 x/z 落在碰撞块范围内
      if (jawBB.max.x > 0.7407 && jawBB.min.x < 1.0891 && jawBB.max.z > 1.3459 && jawBB.min.z < 1.5845) {
        worst.jawLow = Math.min(worst.jawLow, jawBB.min.y - SLOT.top);
      }
      if (a.seg !== lastSeg) { lastSeg = a.seg; }
    }
    L.push('流程九帧数 ' + frames + '（每 2 帧采样一次）');
    L.push('盒前沿越界（应 ≤ 0，负值=没顶到）: ' + f(worst.front) + ' m  @seg ' + (worst.frontSeg || '-'));
    L.push('盒侧越界（应 ≤ 0）: ' + f(worst.side) + ' m  @seg ' + (worst.sideSeg || '-'));
    L.push('盒底距带面最小值（应 ≥ 0）: ' + f(worst.boxLow) + ' m');
    L.push('爪底距碰撞块顶最小值（应 ≥ 0）: ' + f(worst.jawLow) + ' m');

    const bb = new THREE.Box3().setFromObject(a.box);
    L.push('流程九结束：盒心(' + f(a.box.position.x) + ', ' + f(a.box.position.y) + ', ' + f(a.box.position.z) + ')  盒底 ' + f(bb.min.y) +
      '  rotY ' + (a.box.rotation.y * 57.2958).toFixed(1) + '°  stage=' + a.stage + ' seg=' + a.seg);

    // ② 流程十接续：再跑 1 秒，看盒子是否从落点被带面接走
    let g2 = 0;
    while (a.active && a.stage === 9 && a.seg < 2 && g2 < 400) { a.update(1 / 60); g2++; }
    L.push('流程十前两段后：盒心(' + f(a.box.position.x) + ', ' + f(a.box.position.y) + ', ' + f(a.box.position.z) + ')  stage=' + a.stage + ' seg=' + a.seg);
    a.active = false;
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
