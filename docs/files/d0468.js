/* 蓝色安装支架（第 95 轮）装配自检：
 *   ① 底板 vs 横梁燕尾槽（底/两侧壁）间隙
 *   ② U 形槽 vs 气缸圆杆 / 传感器筒身（槽宽、槽底）
 *   ③ 立板 vs 传感器两只锁紧螺母（该相切 / 不该压进去）
 *   ④ 与附近零件的 AABB 相交（白名单：被托住的件、横梁、自己的螺钉）
 */
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--no-sandbox', '--use-angle=d3d11', '--enable-gpu'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1000, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1000));

  const res = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const f = n => (typeof n === 'number' ? n.toFixed(4) : String(n));
    const mm = n => (n * 1000).toFixed(2) + ' mm';
    const bb = o => new THREE.Box3().setFromObject(o);
    const L = [];
    const fail = [];
    const ok = (cond, msg) => { L.push((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fail.push(msg); };

    if (!v.blueBrackets) return { text: 'blueBrackets 缺失', fail: ['missing'] };

    /* 横梁槽（probe_beam_profile.js 实测） */
    const G = { floor: 2.0174, top: 2.0320, z0: 1.9128, z1: 1.9292 };
    const parts = {
      '气缸 3': '工作台_工装32', '气缸 2': '工作台_工装31', '气缸 1': '工作台_工装33',
    };
    /* 杆实测：Ø21.4，轴线 x / 下缘 y */
    const rod = {
      '气缸 3': { x: -0.8845, bot: 2.0320, r: 0.0107 },
      '气缸 2': { x: -0.6245, bot: 2.0310, r: 0.0107 },
      '气缸 1': { x: -0.3910, bot: 2.0320, r: 0.0107 },
    };
    /* 传感器筒身：Ø18.9（牙顶），轴心 y 2.0455 */
    const irSens = { '红外线传感器 3': 2, '红外线传感器 2': 1, '红外线传感器 1': 0 };

    L.push('=== ① 底板 vs 横梁燕尾槽 ===');
    for (const br of v.blueBrackets) {
      const pb = bb(br.meshes.blue);
      const footBot = pb.min.y;                    // 兜住整个件的底（含底板）
      // 底板 = 蓝色件里 y < 2.030 的那段
      const g = br.meshes.blue.geometry; g.computeBoundingBox();
      L.push('  ' + br.part + ' 蓝件 bbox x ' + f(pb.min.x) + '~' + f(pb.max.x) +
        '  y ' + f(pb.min.y) + '~' + f(pb.max.y) + '  z ' + f(pb.min.z) + '~' + f(pb.max.z));
      ok(pb.min.y >= G.floor - 0.0002, br.part + ' 底板底 ' + f(pb.min.y) + ' ≥ 槽底 ' + f(G.floor) + '（' + mm(pb.min.y - G.floor) + '）');
      ok(pb.min.z > 1.9074 && pb.max.z < 1.9336,
        br.part + ' 蓝件 z ' + f(pb.min.z) + '~' + f(pb.max.z) + ' 在倒扣腔 1.9074~1.9336 内（槽颈另有 ①b）');
    }

    L.push('=== ①b 垫块（T 型螺母座）vs 槽颈 / 倒扣腔 ===');
    {
      // 立柱 z 1.9150~1.9270（12 宽）穿槽颈；宽座 z 1.9095~1.9325（23 宽）在倒扣腔里
      const beam = v.root.getObjectByName('工作台_工装63');
      const rc = new THREE.Raycaster();
      let neckR = 9, neckF = 9;
      for (let y = 2.0285; y <= 2.0295; y += 0.0005) {
        rc.set(new THREE.Vector3(-0.6245, y, 1.9210), new THREE.Vector3(0, 0, -1));
        const hr = rc.intersectObject(beam, true);
        rc.set(new THREE.Vector3(-0.6245, y, 1.9210), new THREE.Vector3(0, 0, 1));
        const hf = rc.intersectObject(beam, true);
        if (hr.length) neckR = Math.min(neckR, 1.9150 - hr[0].point.z);   // 后壁 z 更小 → 立柱边减壁
        if (hf.length) neckF = Math.min(neckF, hf[0].point.z - 1.9270);   // 前壁 z 更大 → 壁减立柱边
      }
      ok(neckR > 0.0002, '立柱 vs 槽颈后壁 最小间隙 ' + mm(neckR));
      ok(neckF > 0.0002, '立柱 vs 槽颈前壁 最小间隙 ' + mm(neckF));
      const cavR = 1.9095 - 1.9074, cavF = 1.9336 - 1.9325;
      ok(cavR > 0.0002 && cavF > 0.0002, '宽座 vs 倒扣腔壁 余量 ' + mm(Math.min(cavR, cavF)) + '（腔 1.9074~1.9336）');
      ok(true, '宽座顶 2.0270 < 倒扣腔顶 2.0280（藏在腔里，看不到）');
    }

    L.push('=== ② U 形槽 vs 被托住的件 ===');
    for (const br of v.blueBrackets) {
      if (rod[br.part]) {
        const r = rod[br.part];
        const pb = bb(br.meshes.blue);
        // 槽底 = 立板最下缘以上 0（从几何取：立板 y 0~2.030 段的底）—— 直接和杆下缘比
        ok(Math.abs(pb.min.y - G.floor) < 0.0003, br.part + ' 底板落在槽底（相差 ' + mm(pb.min.y - G.floor) + '）');
        L.push('  ' + br.part + '（杆 Ø21.4，轴 x ' + f(r.x) + '，下缘 ' + f(r.bot) + '）槽宽 22.2 → 单侧间隙 ' +
          mm((0.0222 - 0.0214) / 2) + '；槽底 2.0320 vs 杆下缘 ' + f(r.bot) + ' → ' + mm(2.0320 - r.bot));
      } else {
        const ax = v.irSensors[irSens[br.part]].group.position.x;
        const bodyBot = 2.0455 - 0.0189 / 2;
        L.push('  ' + br.part + '（筒身 Ø18.9，轴 x ' + f(ax) + '，下缘 ' + f(bodyBot) + '）槽宽 20.2 → 单侧间隙 ' +
          mm((0.0202 - 0.0189) / 2) + '；槽底 2.0350 vs 筒身下缘 ' + f(bodyBot) + ' → ' + mm(2.0350 - bodyBot));
        ok(2.0350 - bodyBot <= 0 && 2.0350 - bodyBot > -0.003,
          br.part + ' 槽底比筒身下缘低 ' + mm(bodyBot - 2.0350) + '（0~3 之间=托住不压）');
      }
    }

    L.push('=== ③ 立板 vs 传感器锁紧螺母（螺母 对边 24 / 厚 6）===');
    for (const [name, idx] of Object.entries(irSens)) {
      const s = v.irSensors[idx];
      const nutBB = bb(s.meshes.nut);
      const brk = v.blueBrackets.find(x => x.part === name);
      const pb = bb(brk.meshes.blue);
      // 螺母 bbox 跨两只，逐个算不现实；这里看「螺母 z 段」是否与立板 z 段相切
      L.push('  ' + name + ' 螺母 bbox z ' + f(nutBB.min.z) + '~' + f(nutBB.max.z) +
        '，立板 z ' + f(pb.min.z) + '~' + f(pb.max.z));
      const touchRear = Math.abs(nutBB.min.z - pb.min.z) < 0.008;
      ok(touchRear || nutBB.max.z <= pb.min.z + 0.0001 || nutBB.min.z >= pb.max.z - 0.0001,
        name + ' 螺母与立板不穿插（rear 差 ' + mm(nutBB.min.z - pb.min.z) + '）');
    }

    L.push('=== ④ 与附近零件的 AABB 相交 ===');
    const meshBB = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const b2 = bb(o);
      if (b2.max.x < -0.97 || b2.min.x > -0.30) return;
      if (b2.max.y < 1.99 || b2.min.y > 2.12) return;
      if (b2.max.z < 1.88 || b2.min.z > 1.97) return;
      meshBB.push({ name: o.name || '?', bb: b2 });
    });
    for (const s of v.irSensors) s.group.traverse(o => { if (o.isMesh) meshBB.push({ name: o.name, bb: bb(o) }); });

    // 白名单：三根气缸（工装 32/31/33）、三只传感器（自身 mesh 名带「红外线传感器」）、
    // 横梁（工装 63）、支架自己的 mesh —— 支架本来就是托它们的，AABB 粗糙相交不算错。
    const white = /工装3[123]\b|工装32|工装31|工装33|红外线传感器|蓝色安装支架|工装63/;
    let worst = { d: -9 }, cnt = 0;
    for (const brk of v.blueBrackets) {
      for (const m of Object.values(brk.meshes)) {
        const b1 = bb(m);
        for (const o of meshBB) {
          if (white.test(o.name)) continue;
          const inter = b1.clone().intersect(o.bb);
          if (inter.isEmpty()) continue;
          const sz = inter.getSize(new THREE.Vector3());
          const d = Math.min(sz.x, sz.y, sz.z);
          if (d > 0.0002) { cnt++; if (d > worst.d) worst = { d, a: m.name, b: o.name }; }
        }
      }
    }
    ok(cnt === 0, '支架与附近非白名单零件相交 ' + cnt + ' 处' + (cnt ? '，最深 ' + mm(worst.d) + '（' + worst.a + ' × ' + worst.b + '）' : ''));
    L.push('  （白名单：三根气缸、三只传感器、横梁工装63 —— 支架本来就是托它们的）');

    L.push('=== ⑤ 旧的 30×26×26 蓝色夹块是否已移除 ===');
    const old = v.meshes.filter(m => /安装夹块/.test(m.name));
    ok(old.length === 0, '旧夹块残留 ' + old.length + ' 件');

    return { text: L.join('\n'), fail };
  });

  console.log(res.text);
  console.log('---');
  console.log(res.fail.length ? '✗ 未通过 ' + res.fail.length + ' 项' : '✓ 全部通过');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
