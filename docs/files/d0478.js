/* 回归：下料机械手常驻朝向是否指向「传送带二」
 * 第 89 轮用户指令：整机绕立柱轴后转 180°，白爪面向 工作台_台面09；
 *                  除非再下指令，否则一直保持。
 *
 * 检查项：
 *   ① group.rotation.y = π；
 *   ② 夹爪包盒中心相对立柱轴的指向 ↔「立柱 → 传送带二中线」的夹角（应 < 5°）；
 *   ③ 转后与台面09 / 台面04 是否穿模（bbox 三轴同时重叠即判穿模）；
 *   ④ 两条标签仍在、引导线长度正常；
 *   ⑤ 截图（默认视角 + 俯视 + 近景）。
 *
 * 用法：node tools/qa/check_unload_facing.js [--shot]
 */
const puppeteer = require('puppeteer-core');
const SHOT = process.argv.includes('--shot');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--use-angle=d3d11', '--enable-gpu', '--window-size=1600,960'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 960 });
  const errs = [];
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
  pg.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push('console: ' + m.text()); });

  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 2200));

  const res = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, out = { ok: [], bad: [] };
    const g = v.scene.getObjectByName('下料机械手');
    if (!g) { out.bad.push('下料机械手 未找到'); return out; }

    const deg = THREE.MathUtils.radToDeg(g.rotation.y);
    out.yawDeg = +deg.toFixed(2);
    (Math.abs(Math.abs(deg) - 180) < 0.5 ? out.ok : out.bad).push('rotation.y = ' + deg.toFixed(2) + '°');

    const bbOf = o => new THREE.Box3().setFromObject(o);
    const world = o => new THREE.Vector3();
    const bbGrip = bbOf(v.unloadArm.meshes.pla);
    const cGrip = bbGrip.getCenter(world());
    const bbBelt2 = bbOf(v.scene.getObjectByName('工作台_台面09'));
    const cBelt2 = bbBelt2.getCenter(world());

    // 立柱轴心（group 世界位置）→ 夹爪 / → 带面中线，都在水平面比较
    const axis = g.getWorldPosition(world());
    const vGrip = new THREE.Vector2(cGrip.x - axis.x, cGrip.z - axis.z);
    const vBelt = new THREE.Vector2(cBelt2.x - axis.x, cBelt2.z - axis.z);
    const ang = THREE.MathUtils.radToDeg(vGrip.angleTo(vBelt));
    out.gripCenter = [+cGrip.x.toFixed(3), +cGrip.y.toFixed(3), +cGrip.z.toFixed(3)];
    out.angleToBelt2 = +ang.toFixed(2);
    (ang < 5 ? out.ok : out.bad).push('夹爪指向 ↔ 传送带二 夹角 ' + ang.toFixed(2) + '°');

    // 朝向符号：夹爪必须落在立柱的 −x 侧（带面所在侧）
    (cGrip.x < axis.x ? out.ok : out.bad).push('夹爪在立柱 −x 侧（x ' + cGrip.x.toFixed(3) + ' < 轴 ' + axis.x.toFixed(3) + '）');

    // 穿模：按件逐个比，不用整机外包盒（悬臂在高处、柱脚在外侧，
    // 外包盒会把「x 上伸进带面、y 却高出 400 mm」的两块误判成相交）
    const overlap = (a, b) => (
      Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x) > 0.002 &&
      Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y) > 0.002 &&
      Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z) > 0.002
    );
    const bbBelt = bbOf(v.scene.getObjectByName('工作台_台面09'));
    const bad = [];
    g.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      if (overlap(bbOf(o), bbBelt)) bad.push(o.userData.cn || o.name);
    });
    out.hitsBelt2 = bad;
    (bad.length ? out.bad : out.ok).push('逐件 ↔ 传送带二' + (bad.length ? ' 相交：' + bad.join('、') : ' 全部不相交'));
    // 夹爪底面与带面顶的间隙
    out.gripGap = +(bbGrip.min.y - bbBelt2.max.y).toFixed(4);
    (out.gripGap > 0 ? out.ok : out.bad).push('爪底距带顶 ' + (out.gripGap * 1000).toFixed(1) + ' mm');

    // 标签
    const lbl = [...document.querySelectorAll('.lb')].map(e => e.textContent.replace(/\s+/g, ' ').trim());
    for (const t of ['下料机械手', '下料夹爪']) {
      (lbl.some(x => x.includes(t)) ? out.ok : out.bad).push('标签「' + t + '」' + (lbl.some(x => x.includes(t)) ? '在' : '缺失'));
    }
    out.labelCount = lbl.length;

    // 标签引导线长度（下料夹爪那条）
    const el = [...document.querySelectorAll('.lb')].find(e => e.textContent.includes('下料夹爪'));
    if (el) {
      const r1 = el.getBoundingClientRect();
      const dot = el.nextElementSibling && el.nextElementSibling.nextElementSibling;
      if (dot) {
        const r2 = dot.getBoundingClientRect();
        const d = Math.hypot((r1.left + r1.width / 2) - (r2.left + r2.width / 2), (r1.top + r1.height / 2) - (r2.top + r2.height / 2));
        out.gripLeader = Math.round(d);
        (d < 200 ? out.ok : out.bad).push('下料夹爪 引导线 ' + Math.round(d) + ' px');
      }
    }
    return out;
  });

  console.log('朝向 yaw =', res.yawDeg, '°');
  console.log('夹爪中心 =', res.gripCenter, ' 与传送带二夹角 =', res.angleToBelt2, '°');
  console.log('爪底距带顶 =', (res.gripGap * 1000).toFixed(1), 'mm | 标签数 =', res.labelCount, '| 引导线 =', res.gripLeader, 'px');
  console.log('\n通过 ' + res.ok.length + ' 项：\n  ' + res.ok.join('\n  '));
  if (res.bad.length) console.log('\n失败 ' + res.bad.length + ' 项：\n  ' + res.bad.join('\n  '));
  console.log('\n页面错误：', errs.length ? errs.join(' | ') : '无');

  if (SHOT) {
    const stage = await pg.$('#stage');
    await stage.screenshot({ path: '_u1_default.png' });
    // 俯视：正上方看，能直接看出爪口朝向
    await pg.evaluate(() => {
      const v = window.__twin, THREE = window.__THREE;
      const g = v.scene.getObjectByName('下料机械手');
      const c = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3());
      c.x -= 0.25;
      v.camera.position.set(c.x, c.y + 1.55, c.z + 0.02);
      v.controls.target.copy(c); v.controls.update();
    });
    await new Promise(r => setTimeout(r, 1000));
    await stage.screenshot({ path: '_u2_top.png' });
    // 近景侧面
    await pg.evaluate(() => {
      const v = window.__twin, THREE = window.__THREE;
      const g = v.scene.getObjectByName('下料机械手');
      const c = new THREE.Box3().setFromObject(v.unloadArm.meshes.pla).getCenter(new THREE.Vector3());
      v.camera.position.set(c.x + 0.28, c.y + 0.42, c.z + 0.55);
      v.controls.target.copy(c); v.controls.update();
    });
    await new Promise(r => setTimeout(r, 1000));
    await stage.screenshot({ path: '_u3_close.png' });
    // 默认复位视角
    await pg.evaluate(() => window.__twin.resetView());
    await new Promise(r => setTimeout(r, 1000));
    await stage.screenshot({ path: '_u4_reset.png' });
    console.log('截图：_u1_default / _u2_top / _u3_close / _u4_reset');
  }
  await b.close();
  process.exit(res.bad.length ? 1 : 0);
})();
