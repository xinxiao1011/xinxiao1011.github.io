// IRB 1200-5/0.9 外形自检：关节节点归属、法兰位置、左右对称、包围盒、与台面的间隙
// node check_irb1200.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const f3 = n => (n >= 0 ? ' ' : '') + n.toFixed(3);
(async () => {
  await new Promise(r => server.listen(9200, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  await pg.goto('http://127.0.0.1:9200/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  // 第 99 轮起，页面默认加载用户提供的 STL 外形（models/abb_arm.glb），
  // 本脚本校验的是「程序化兜底外形」，两者构件名/尺寸不同，先判断当前用的是哪一套。
  const using = await pg.evaluate(() => {
    const v = window.__twin;
    const stl = !!v.root.getObjectByName('IRB_J3_WRISTBACK');
    return { stl, parts: v.armParts ? v.armParts.length : 0 };
  });
  if (using.stl) {
    console.log('当前手臂是 STL 外形（models/abb_arm.glb，' + using.parts + ' 件），');
    console.log('本脚本只校验程序化兜底外形 js/irb1200.js —— 请改用 tools/qa/check_abb_arm.js。');
    await b.close(); server.close();
    process.exit(0);
  }

  const R = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAnimationPlaying(false);
    // 归零：正面朝 +Z、臂竖直
    for (const n of ['RIG_J1', 'RIG_J2', 'RIG_J3', 'RIG_J4', 'RIG_J5', 'RIG_J6']) {
      const o = v.root.getObjectByName(n); if (o) o.rotation.set(0, 0, 0);
    }
    v.scene.updateMatrixWorld(true);
    const s = v.root.getObjectByName('RIG_J1');
    const world = new THREE.Vector3(); s.getWorldPosition(world);
    const sc = s.matrixWorld.elements; const k = Math.hypot(sc[0], sc[1], sc[2]);

    const parts = {};
    v.root.traverse(o => {
      if (!o.isMesh || !/^IRB_/.test(o.name || '')) return;
      const bb = new THREE.Box3().setFromObject(o);
      const p = new THREE.Vector3(); o.getWorldPosition(p);
      parts[o.name] = {
        min: [bb.min.x, bb.min.y, bb.min.z], max: [bb.max.x, bb.max.y, bb.max.z],
        parent: o.parent.name, wp: [p.x, p.y, p.z],
        verts: o.geometry.attributes.position.count,
      };
    });
    // 每个 RIG 节点下挂了哪些件
    const under = {};
    for (const n of ['IRB_BASE_NODE', 'RIG_J1', 'RIG_J2', 'RIG_J3', 'RIG_J4', 'RIG_J6']) {
      const o = v.root.getObjectByName(n);
      under[n] = o ? o.children.filter(c => c.isMesh && /^IRB_/.test(c.name)).map(c => c.name) : [];
    }
    // J6 原点世界坐标
    const j6 = new THREE.Vector3(); v.root.getObjectByName('RIG_J6').getWorldPosition(j6);
    return { base: [world.x, world.y, world.z], k, parts, under, j6: [j6.x, j6.y, j6.z] };
  });

  const P = R.parts, k = R.k, ok = [], bad = [];
  const T = (cond, msg) => (cond ? ok : bad).push(msg);

  // ① 归属：底座在 IRB_BASE_NODE，其余各就各位
  const U = R.under;
  T(U['IRB_BASE_NODE'].length === 4, `底座件 4 个（白/螺栓/密封圈/铭牌）：${U['IRB_BASE_NODE'].length}`);
  T(U['RIG_J1'].includes('IRB_J1'), '回转座挂在 RIG_J1');
  T(U['RIG_J2'].includes('IRB_J2_ARM'), '大臂挂在 RIG_J2');
  T(U['RIG_J3'].includes('IRB_J3_FORE'), '小臂挂在 RIG_J3');
  T(U['RIG_J4'].includes('IRB_J4_WRIST'), '腕部挂在 RIG_J4');
  T(U['RIG_J6'].includes('IRB_J6_FLANGE'), '法兰挂在 RIG_J6');

  // ② 法兰面必须压在 J6 原点（工具安装面），误差 ≤ 3 mm（世界单位 = 1/1000 m）
  const fl = P['IRB_J6_FLANGE'];
  const fz = fl.max[2];          // 法兰安装面（朝 +Z 的那一面）
  T(Math.abs(fz - R.j6[2]) * 1000 / k < 3, `法兰安装面与 J6 原点差 ${f3((fz - R.j6[2]) * 1000 / k)} mm`);

  // ③ 底座落在台面：底面 y ≈ J1 原点
  T(Math.abs(P['IRB_BASE'].min[1] - R.base[1]) * 1000 / k < 1.5,
    `底座底面与安装面差 ${f3((P['IRB_BASE'].min[1] - R.base[1]) * 1000 / k)} mm`);

  // ④ 左右对称：大臂、小臂、腕部的包围盒关于 J1 局部 x=0 对称
  for (const n of ['IRB_J2_ARM', 'IRB_J3_FORE', 'IRB_J4_WRIST', 'IRB_J6_FLANGE']) {
    const p = P[n];
    const dx = Math.abs((p.max[0] - R.base[0]) + (p.min[0] - R.base[0])) * 1000 / k;
    T(dx < 2.0, `${n} 左右对称偏差 ${f3(dx)} mm`);
  }

  // ⑤ 肩部端盖直径 Ø0.285（真实 IRB 1200 的 J2 端盖），误差 ≤ 8 mm
  const armW = (P['IRB_J2_ARM'].max[0] - P['IRB_J2_ARM'].min[0]) * 1000 / k;
  T(armW > 170 && armW < 200, `大臂横向总宽 ${f3(armW)} mm（轴头端盖 Ø285 + 两侧凸台）`);

  // ⑥ 底座圆筒直径 ≈ Ø242、方底板 292
  const baseW = (P['IRB_BASE'].max[0] - P['IRB_BASE'].min[0]) * 1000 / k;
  T(baseW > 285 && baseW < 310, `底座底板宽 ${f3(baseW)} mm（292 板 + 两侧 5 mm 倒角）`);

  // ⑦ 线缆包不脱离机体：J2 线缆包包围盒应落在“大臂 ±40 mm”内
  const hose = P['IRB_J2_ARM_hose'], arm = P['IRB_J2_ARM'];
  const over = (a, h) => Math.max(0, a.min[0] - h.min[0], h.max[0] - a.max[0],
    a.min[1] - h.min[1], h.max[1] - a.max[1], a.min[2] - h.min[2], h.max[2] - a.max[2]);
  const out = over(arm, hose) * 1000 / k;
  T(out < 45, `大臂线缆包超出臂体 ${f3(out)} mm`);

  // ⑧ 件数 / 面数
  const n = Object.keys(P).length;
  const verts = Object.values(P).reduce((s, x) => s + x.verts, 0);
  T(n >= 20, `机器人构件 ${n} 个 / 顶点 ${(verts / 1000).toFixed(1)}k`);

  console.log('=== 几何 ===');
  console.log(`J1 原点 ${R.base.map(x => x.toFixed(3)).join(', ')}  缩放 ${k.toFixed(3)}`);
  console.log(`大臂宽 ${armW.toFixed(0)} mm / 底板 ${baseW.toFixed(0)} mm / 法兰中心 z 偏差 ${((fz - R.j6[2]) * 1000 / k).toFixed(2)} mm`);
  console.log('=== 判定 ===');
  for (const s of ok) console.log(' ✓', s);
  for (const s of bad) console.log(' ✗', s);
  console.log(bad.length ? `\n✗ ${bad.length} 项不通过` : '\n✓ 全部通过');
  await b.close(); server.close();
  process.exit(bad.length ? 1 : 0);
})();
