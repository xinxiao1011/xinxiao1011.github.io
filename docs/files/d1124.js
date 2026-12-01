/* 第 172 轮：流程九「白色 L 形包夹指夹取盒子」穿模测量
 * 量什么：两片白爪的顶点在盒子局部坐标里的位置 —— 越过盒壁多少（穿模深度）。
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round172/';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  pg.on('pageerror', e => console.log('ERR ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1500);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.toggleLabels(false);
    const orig = fa.update.bind(fa); fa.update = () => {};
    fa.trigger();
    let n = 0;
    while (n < 60000) { orig(0.0333); n++; if (fa.stage === 8 && fa.seg >= 5) break; if (!fa.active) break; }
    v.scene.updateMatrixWorld(true);

    const arm = v.unloadArm, box = fa.box;
    // 盒子局部 AABB（几何包围盒，盒体本体）
    let bodyBB = null, bodyName = '';
    box.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox.clone();
      if (!bodyBB) { bodyBB = bb; bodyName = o.name; }
      else bodyBB.union(bb);
    });
    const inv = new T.Matrix4().copy(box.matrixWorld).invert();
    const tmp = new T.Vector3();

    const meas = [];
    for (const jp of arm.jawParts) {
      const m = jp.m;
      m.updateMatrixWorld(true);
      const pos = m.geometry.attributes.position;
      let inside = 0, maxPen = 0, minY = 1e9, maxY = -1e9;
      const toMat = new T.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      const penAxis = { x: 0, z: 0 };
      for (let i = 0; i < pos.count; i++) {
        tmp.fromBufferAttribute(pos, i).applyMatrix4(toMat);
        minY = Math.min(minY, tmp.y); maxY = Math.max(maxY, tmp.y);
        const pxn = bodyBB.max.x - tmp.x, nxp = tmp.x - bodyBB.min.x;
        const pzn = bodyBB.max.z - tmp.z, nzp = tmp.z - bodyBB.min.z;
        if (pxn > 0 && nxp > 0 && pzn > 0 && nzp > 0 && tmp.y > bodyBB.min.y && tmp.y < bodyBB.max.y) {
          inside++;
          // 穿模深度 = 进入盒子最浅的那个方向（从哪面插进去的）
          const d = Math.min(pxn, nxp, pzn, nzp);
          if (d > maxPen) maxPen = d;
          if (Math.min(pxn, nxp) < Math.min(pzn, nzp)) { if (pxn < nxp) penAxis.x = Math.max(penAxis.x, pxn); else penAxis.x = Math.max(penAxis.x, nxp); }
          else { if (pzn < nzp) penAxis.z = Math.max(penAxis.z, pzn); else penAxis.z = Math.max(penAxis.z, nzp); }
        }
      }
      meas.push({ name: m.name, sign: jp.sign, verts: pos.count, inside, maxPenMm: +(maxPen / 0.00238555).toFixed(2),
        yMinMm: +(minY / 0.00238555).toFixed(1), yMaxMm: +(maxY / 0.00238555).toFixed(1) });
    }

    // 盒子世界 AABB + 白爪世界 AABB
    const bbBox = new T.Box3().setFromObject(box);
    const bbJ1 = new T.Box3().setFromObject(arm.jawParts[0].m);
    const bbJ2 = new T.Box3().setFromObject(arm.jawParts[1].m);
    const f = x => +(x / 0.00238555).toFixed(1);
    const fmt = bb => [f(bb.min.x), f(bb.max.x), f(bb.min.y), f(bb.max.y), f(bb.min.z), f(bb.max.z)];

    return {
      n, stage: fa.stage, seg: fa.seg, boxName: bodyName,
      bodyBBmm: [f(bodyBB.min.x), f(bodyBB.max.x), f(bodyBB.min.y), f(bodyBB.max.y), f(bodyBB.min.z), f(bodyBB.max.z)],
      boxW: f(bbBox.max.x - bbBox.min.x), boxD: f(bbBox.max.z - bbBox.min.z), boxH: f(bbBox.max.y - bbBox.min.y),
      jaws: meas,
      jaw1World: fmt(bbJ1), jaw2World: fmt(bbJ2), boxWorld: fmt(bbBox),
      jawParam: { open: 88.06 + 4.771 * 4.15 },
    };
  });
  console.log(JSON.stringify(out, null, 1));
  fs.writeFileSync(OUT + 'grip_measure.json', JSON.stringify(out, null, 1));
  await b.close();
})();
