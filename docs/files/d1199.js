/* 流程九 · 对位复核（第 91 轮）
 * 直接把下料机械手摆到「取盒 / 放盒」两个姿态，量爪口中心与盒心、带面中线的偏差。
 * 顺带核对：爪底与碰撞块顶面 / 带面的间隙，气缸缩回时白爪顶与横梁下沿的间隙。
 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 400));

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, L = [];
    const f = n => (+n).toFixed(4);
    const arm = v.unloadArm;
    L.push('arm: BEAM_EXT_MM=' + arm.BEAM_EXT_MM + '  CYL_REF_MM=' + arm.CYL_REF_MM + '  lowerParts=' + arm.lowerParts.length + '  endParts=' + arm.endParts.length + '  jawParts=' + arm.jawParts.length);
    const bbOf = o => new THREE.Box3().setFromObject(o);
    const put = (yaw, cyl, jaw) => {
      arm.group.rotation.y = THREE.MathUtils.degToRad(yaw);
      arm.setCyl(cyl); arm.setJaw(jaw);
      arm.group.updateMatrixWorld(true);
      const bb = bbOf(arm.meshes.pla);
      const c = bb.getCenter(new THREE.Vector3());
      return { c, bb };
    };
    const line = (tag, r) => L.push(tag.padEnd(26) + ' 爪口中心(' + f(r.c.x) + ', ' + f(r.c.y) + ', ' + f(r.c.z) + ')  爪底 y ' + f(r.bb.min.y) +
      '  包盒 x ' + f(r.bb.min.x) + '~' + f(r.bb.max.x) + ' z ' + f(r.bb.min.z) + '~' + f(r.bb.max.z));

    // 盒心目标：x 0.916 / z 1.5135；带面中线：x 待定 / z 2.177
    let r = put(87.8, 0, 5.6); line('取盒 yaw87.8 cyl0', r);
    L.push('  → 与盒心差 dx=' + f(r.c.x - 0.916) + '  dz=' + f(r.c.z - 1.5135));
    r = put(87.8, -50, 5.6); line('转臂 yaw87.8 cyl-50', r);
    r = put(177.8, -11.6, 5.6); line('放盒 yaw177.8 cyl-11.6', r);
    L.push('  → 与带面中线差 dz=' + f(r.c.z - 2.177));

    // 各姿态下：白爪顶 / 横梁下沿 / 碰撞块顶 / 带面
    const beam = [];
    arm.group.traverse(o => { if (o.isMesh && /悬臂横梁/.test(o.userData.cn || '')) beam.push(bbOf(o)); });
    const bumper = bbOf(v.root.getObjectByName('碰撞块') || v.root.getObjectByName('工作台_工装78'));
    L.push('');
    L.push('碰撞块 y ' + f(bumper.min.y) + '~' + f(bumper.max.y) + '  z ' + f(bumper.min.z) + '~' + f(bumper.max.z));
    L.push('横梁下沿 y ' + f(Math.min(...beam.map(b2 => b2.min.y))));
    r = put(87.8, -50, 5.6);
    L.push('缩回时白爪顶 y ' + f(r.bb.max.y) + '（应在横梁下沿之下）');
    r = put(87.8, 0, 5.6);
    L.push('夹取时爪底 y ' + f(r.bb.min.y) + '  vs 碰撞块顶 ' + f(bumper.max.y));

    arm.group.rotation.y = Math.PI; arm.setCyl(-50); arm.setJaw(0); arm.group.updateMatrixWorld(true);
    L.push('');
    L.push('常驻（yaw180 / cyl-50）爪口中心 ' + bbOf(arm.meshes.pla).getCenter(new THREE.Vector3()).toArray().map(f).join(', '));
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
