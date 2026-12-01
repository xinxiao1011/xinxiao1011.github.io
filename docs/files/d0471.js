/* 流程十逐帧自检（第 93 轮）：盒子被气缸推入成品桥1 后顺斜槽滑到最末端
 *   ① 盒底与槽面的间隙（全程不得 < 0，也不该 > 6 mm 悬空）
 *   ② 盒前棱有没有压进末端挡边（挡边根部 z 2.7550）
 *   ③ 盒侧与槽壁（内壁 x −0.4755 / −0.3323）间隙
 *   ④ 推板回程时有没有挂住盒背
 *   ⑤ 末态盒心 / 倾角 / 盒底高度
 * 用法：node tools/qa/check_flow10.js
 */
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 1200000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 600 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 600));

  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, a = v.flowAction;
    const L = [];
    const f = n => n.toFixed(4);
    v.setAnimationPlaying(false);
    if (v.mixer) v.mixer.setTime(0);
    a.trigger();

    const bridge = v.root.getObjectByName('工作台_工装37');
    const rc = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const floorAt = (x, z) => {
      rc.set(new THREE.Vector3(x, 2.60, z), down);
      const h = rc.intersectObject(bridge, true);
      return h.length ? h[0].point.y : null;
    };

    const BOX_BOTTOM = 0.0585, HALF = 0.055;
    const LIP_Z = 2.7550;
    const WALL_L = -0.4755, WALL_R = -0.3323;

    const worst = { clear: 9, clearSeg: '', front: -9, frontSeg: '', sideL: 9, sideR: 9, plate: 9, plateSeg: '' };
    const tail = [];
    let frames = 0, last = null;

    // 先把流程跑到流程十（stage 9）之前
    let guard = 0;
    while (a.active && a.stage < 9 && guard < 60000) { a.update(1 / 60); guard++; }

    const p = new THREE.Vector3();
    while (a.active && a.stage === 9) {
      a.update(1 / 60);
      frames++;
      const seg = a.seg;
      const box = a.box;
      if (!box) break;
      box.updateMatrixWorld(true);

      // 盒底 5×5 采样点（盒 group 局部：底 −BOX_BOTTOM）
      let minClear = 9, maxClear = -9;
      if (seg >= 6) {
        for (let iu = 0; iu <= 4; iu++) {
          for (let iv = 0; iv <= 4; iv++) {
            const u = -HALF + (2 * HALF) * iu / 4;
            const vv = -HALF + (2 * HALF) * iv / 4;
            p.set(u, -BOX_BOTTOM, vv).applyMatrix4(box.matrixWorld);
            const fy = floorAt(p.x, p.z);
            if (fy === null) continue;
            const c = p.y - fy;
            if (c < minClear) minClear = c;
            if (c > maxClear) maxClear = c;
          }
        }
        if (minClear < worst.clear) { worst.clear = minClear; worst.clearSeg = seg + ':' + frames; }
        if (seg >= 8 && minClear < -0.0005) {
          L.push('  ✗ 盒底吃进槽面 ' + f(minClear) + ' m  @seg ' + seg + ' 帧 ' + frames);
        }
      }

      // 盒前棱 z（底面前缘）
      p.set(0, -BOX_BOTTOM, HALF).applyMatrix4(box.matrixWorld);
      const frontZ = p.z;
      if (seg >= 8 && frontZ > worst.front) { worst.front = frontZ; worst.frontSeg = seg + ':' + frames; }

      // 盒侧（包围盒）—— 只看盒子进槽之后
      const bb = new THREE.Box3().setFromObject(box);
      if (seg >= 6) {
        worst.sideL = Math.min(worst.sideL, bb.min.x - WALL_L);
        worst.sideR = Math.min(worst.sideR, WALL_R - bb.max.x);
      }

      // 推板前缘 vs 盒背面：推板只到 y 2.048~2.158，所以按「该高度上盒背面」比，
      // 用底面后棱（更低、更靠后）比会误报。
      if (seg >= 8) {
        const plateFront = a.pusher.grp.position.z + a.pusher.plate.position.z + 0.005;
        const th = box.rotation.x;
        p.set(0, -BOX_BOTTOM, -HALF).applyMatrix4(box.matrixWorld);       // 底面后棱
        const zRearBottom = p.z, yRearBottom = p.y;
        const zRearAtPlate = zRearBottom + (2.048 - yRearBottom) * Math.tan(th);   // 推板下沿 2.048，缝最窄
        const gap = zRearAtPlate - plateFront;
        if (gap < worst.plate) { worst.plate = gap; worst.plateSeg = seg + ':' + frames; }
      }

      if (seg >= 10) {
        last = {
          seg,
          box: box.position.toArray().map(n => +n.toFixed(4)),
          tilt: +(box.rotation.x * 57.2958).toFixed(2),
          frontZ: +frontZ.toFixed(4),
          bottomMinY: +bb.min.y.toFixed(4),
          clear: +minClear.toFixed(4),
        };
        if (frames % 6 === 0 || seg >= 11) tail.push(seg + ' ' + JSON.stringify(last));
      }
    }

    L.push('帧数 ' + frames + '，最后 stage=' + a.stage + ' active=' + a.active);
    L.push('① 盒底最小间隙（应 ≥ 0 且 ≤ 0.006）: ' + f(worst.clear) + ' m  @' + worst.clearSeg);
    L.push('② 盒前棱最远到 z ' + f(worst.front) + '，挡边根部 2.7550，越过 ' + f(worst.front - 2.7550) + ' m（应 ≤ 0）  @' + (worst.frontSeg || '-'));
    L.push('③ 盒侧间隙 左/右（应 > 0）: ' + f(worst.sideL) + ' / ' + f(worst.sideR) + ' m');
    L.push('④ 推板前缘与盒背最小间隙（应 ≥ 0）: ' + f(worst.plate) + ' m  @' + (worst.plateSeg || '-'));
    L.push('⑤ 末态: ' + JSON.stringify(last));
    L.push('—— 末段抽样 ——');
    L.push(tail.slice(-14).join('\n'));
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
