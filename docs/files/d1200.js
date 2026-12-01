/* 流程九 · 细节取证（第 91 轮）
 * 用户要求：
 *   ① 盒子必须撞到「碰撞块最里面的方形区域」才停（传送带最末端），不是撞外沿就停；
 *   ② 取盒时不许「悬臂横梁伸长」，应改由「伸缩气缸」上下伸缩带动白色 L 形包夹指下降。
 *
 * 本脚本只取证，不改场景：
 *   A. 工作台_工装78（碰撞块）几何：世界包围盒 + 按 z 分段的顶点 y 分布（找立边/凹槽）
 *   B. 传送带末端俯视高度图（射线打顶面）：找方形凹坑的四个内壁
 *   C. 下料机械手逐件：中文名 / 本地包围盒 / yaw180 与 yaw90 的世界包围盒（找气缸杆）
 */
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAnimationPlaying(false);
    if (v.mixer) v.mixer.setTime(0);
    v.root.updateMatrixWorld(true);
  });
  await new Promise(r => setTimeout(r, 500));

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    const f = n => (+n).toFixed(4);
    const L = [];
    const bbOf = o => new THREE.Box3().setFromObject(o);
    const show = (tag, bb) => L.push(tag + ': x ' + f(bb.min.x) + '~' + f(bb.max.x) + ' | y ' + f(bb.min.y) + '~' + f(bb.max.y) + ' | z ' + f(bb.min.z) + '~' + f(bb.max.z));

    /* ---------- A. 碰撞块 ---------- */
    L.push('===== A. 工作台_工装78（碰撞块） =====');
    const bump = v.root.getObjectByName('工作台_工装78');
    if (!bump) L.push('MISSING');
    else {
      const bb = bbOf(bump);
      show('bbox', bb);
      L.push('visible=' + bump.visible + ' mat=' + (bump.material && bump.material.name));
      // 按 z 分成 12 段，统计每段顶面最高点（用射线，比顶点更可靠）
      const rc = new THREE.Raycaster();
      const cx = (bb.min.x + bb.max.x) / 2;
      const rows = [];
      const N = 24;
      for (let k = 0; k < N; k++) {
        const z = bb.min.z + (bb.max.z - bb.min.z) * (k + 0.5) / N;
        rc.set(new THREE.Vector3(cx, 2.5, z), new THREE.Vector3(0, -1, 0));
        const hit = rc.intersectObject(bump, true).filter(h => h.object.visible)[0];
        rows.push(z.toFixed(3) + ' -> ' + (hit ? hit.point.y.toFixed(4) : 'none'));
      }
      L.push('中线 x=' + f(cx) + ' 沿 z 的顶面高度:');
      L.push('  ' + rows.join(' | '));
    }

    /* ---------- B. 末端俯视高度图 ---------- */
    L.push('');
    L.push('===== B. 传送带末端顶面高度图（单位 mm，取整；none=无遮挡） =====');
    const rc2 = new THREE.Raycaster();
    const x0 = 0.62, x1 = 1.14, z0 = 1.18, z1 = 1.98;
    const NX = 27, NZ = 33;
    const xs = [], zs = [];
    for (let i = 0; i < NX; i++) xs.push(x0 + (x1 - x0) * i / (NX - 1));
    for (let j = 0; j < NZ; j++) zs.push(z0 + (z1 - z0) * j / (NZ - 1));
    L.push('      x: ' + xs.map(x => String(Math.round(x * 1000)).padStart(4)).join(''));
    for (let j = 0; j < NZ; j++) {
      let line = 'z' + String(Math.round(zs[j] * 1000)).padStart(4) + ':';
      for (let i = 0; i < NX; i++) {
        rc2.set(new THREE.Vector3(xs[i], 2.6, zs[j]), new THREE.Vector3(0, -1, 0));
        const hs = rc2.intersectObjects(v.scene.children, true).filter(h => h.object.visible && h.object.type === 'Mesh');
        let val = '   .';
        if (hs.length) val = String(Math.round(hs[0].point.y * 1000)).padStart(4);
        line += val;
      }
      L.push(line);
    }

    /* ---------- C. 下料机械手逐件 ---------- */
    L.push('');
    L.push('===== C. 下料机械手逐件（本地 mm / yaw180 世界） =====');
    const g = v.scene.getObjectByName('下料机械手');
    if (!g) L.push('MISSING 下料机械手');
    else {
      const K = g.scale.x;
      g.traverse(o => {
        if (!o.isMesh || !o.geometry) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const lb = o.geometry.boundingBox;
        const wb = bbOf(o);
        L.push([
          (o.userData.cn || o.name).padEnd(24),
          'local x[' + f(lb.min.x / 1) + ',' + f(lb.max.x) + '] y[' + f(lb.min.y) + ',' + f(lb.max.y) + '] z[' + f(lb.min.z) + ',' + f(lb.max.z) + ']',
          '| world y ' + f(wb.min.y) + '~' + f(wb.max.y) + ' z ' + f(wb.min.z) + '~' + f(wb.max.z) + ' x ' + f(wb.min.x) + '~' + f(wb.max.x),
        ].join(' '));
      });
      L.push('K=' + K + '  group.pos=' + g.position.toArray().map(f).join(',') + '  restYaw=' + g.userData.restYawDeg);
      // yaw 90 时夹爪包盒
      const grip = v.unloadArm.meshes.pla;
      for (const deg of [180, 90, 0]) {
        g.rotation.y = THREE.MathUtils.degToRad(deg); g.updateMatrixWorld(true);
        const wb = bbOf(grip);
        L.push('  yaw ' + deg + '° 夹爪包盒 中心(' + f((wb.min.x + wb.max.x) / 2) + ',' + f((wb.min.y + wb.max.y) / 2) + ',' + f((wb.min.z + wb.max.z) / 2) + ') 底 y ' + f(wb.min.y) + ' | x ' + f(wb.min.x) + '~' + f(wb.max.x) + ' z ' + f(wb.min.z) + '~' + f(wb.max.z));
      }
      g.rotation.y = THREE.MathUtils.degToRad(g.userData.restYawDeg || 180); g.updateMatrixWorld(true);
    }

    /* ---------- D. 盒子（FLOW_BOX）尺寸 ---------- */
    L.push('');
    L.push('===== D. 盒子 =====');
    const fb = v.scene.getObjectByName('FLOW_BOX');
    if (fb) {
      const wb = bbOf(fb);
      show('box world', wb);
      L.push('pos=' + fb.position.toArray().map(f).join(','));
    }
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
