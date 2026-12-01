// STL 手臂外形自检（第 99 轮）：挂载归属、关节对位、件间衔接、法兰面、底座落台、左右对称
// node tools/qa/check_abb_arm.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
const f3 = n => (n >= 0 ? ' ' : '') + n.toFixed(3);
const ok = [], bad = [];
const T = (c, msg) => (c ? ok : bad).push(msg);

(async () => {
  await new Promise(r => server.listen(9210, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  await pg.goto('http://127.0.0.1:9210/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 700));

  const R = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAnimationPlaying(false);
    // 各轴归零：正面朝 +Z、大臂竖直、小臂水平、法兰同轴
    for (const n of ['RIG_J1', 'RIG_J2', 'RIG_J3', 'RIG_J4', 'RIG_J5', 'RIG_J6']) {
      const o = v.root.getObjectByName(n); if (o) o.rotation.set(0, 0, 0);
    }
    v.scene.updateMatrixWorld(true);

    const j1 = v.root.getObjectByName('RIG_J1');
    const base = j1.getWorldPosition(new THREE.Vector3());
    const e = j1.matrixWorld.elements;
    const k = Math.hypot(e[0], e[1], e[2]);            // 归一化缩放（局部 → 世界）

    const wp = n => {
      const o = v.root.getObjectByName(n);
      return o ? o.getWorldPosition(new THREE.Vector3()) : null;
    };
    const jp = {};
    for (const n of ['RIG_J1', 'RIG_J2', 'RIG_J3', 'RIG_J4', 'RIG_J6']) jp[n] = wp(n);

    const parts = {};
    v.root.traverse(o => {
      if (!o.isMesh || !/^IRB_/.test(o.name || '')) return;
      const bb = new THREE.Box3().setFromObject(o);
      parts[o.name] = {
        min: [bb.min.x, bb.min.y, bb.min.z], max: [bb.max.x, bb.max.y, bb.max.z],
        parent: o.parent.name, verts: o.geometry.attributes.position.count,
      };
    });
    // 台面（底座应该坐在它上面）
    let tableY = null;
    const rc = new THREE.Raycaster(base.clone().add(new THREE.Vector3(0, 0.02, 0)), new THREE.Vector3(0, -1, 0), 0, 5);
    const hit = rc.intersectObjects(v.meshes, false).filter(h => h.object.visible && !/^IRB_/.test(h.object.name || ''))[0];
    if (hit) tableY = hit.point.y;
    return { k, base: base.toArray(), jp, parts, tableY };
  });

  const P = R.parts, k = R.k;
  const mm = v => v * 1000 / k;                        // 世界单位 → 真机 mm
  const box = n => P[n];

  // ① 八件齐全、挂载正确
  const NEED = {
    IRB_BASE: 'IRB_BASE_NODE', IRB_J1: 'RIG_J1', IRB_J2_ARM: 'RIG_J2', IRB_J2_ARM_red: 'RIG_J2',
    IRB_J3_FORE: 'RIG_J3', IRB_J4_WRIST: 'RIG_J3', IRB_J3_WRISTBACK: 'RIG_J3', IRB_J6_FLANGE: 'RIG_J6',
  };
  T(Object.keys(NEED).every(n => P[n]), `件数齐全（${Object.keys(P).length} 件）`);
  for (const [n, host] of Object.entries(NEED)) {
    T(P[n] && P[n].parent === host, `${n} 挂在 ${host}`);
  }

  // ② 底座落在台面
  T(Math.abs(P.IRB_BASE.min[1] - R.base[1]) * 1000 / k < 2,
    `底座底面与安装面差 ${f3((P.IRB_BASE.min[1] - R.base[1]) * 1000 / k)} mm`);
  if (R.tableY != null) {
    T(Math.abs(P.IRB_BASE.min[1] - R.tableY) * 1000 / k < 3,
      `底座底面与台面差 ${f3((P.IRB_BASE.min[1] - R.tableY) * 1000 / k)} mm`);
  }

  // ③ 法兰面压在 J6 原点（工具安装面）
  const fz = P.IRB_J6_FLANGE.max[2];
  T(Math.abs(fz - R.jp.RIG_J6.z) * 1000 / k < 4, `法兰安装面与 J6 原点差 ${f3((fz - R.jp.RIG_J6.z) * 1000 / k)} mm`);

  // ④ 关节被对应零件包住（不是挂在错件上）
  const inside = (n, p) => {
    const q = P[n];
    return q && p.y >= q.min[1] - 1e-6 && p.y <= q.max[1] + 1e-6 && p.z >= q.min[2] - 1e-6 && p.z <= q.max[2] + 1e-6;
  };
  T(inside('IRB_J2_ARM', R.jp.RIG_J2), 'J2 轴心落在大臂包围盒内');
  T(inside('IRB_J3_FORE', R.jp.RIG_J3) || inside('IRB_J4_WRIST', R.jp.RIG_J3), 'J3 轴心落在小臂/腕壳包围盒内');

  // ⑤ 件间必须有重叠（不能出现断开悬空的缝）
  // 允许“刚好贴面”（分开建模的铸件本来就是面贴面），只抓真的断开
  const overlap = (a, c, axis) => Math.min(P[a].max[axis], P[c].max[axis]) - Math.max(P[a].min[axis], P[c].min[axis]);
  T(overlap('IRB_BASE', 'IRB_J1', 1) > 0 && overlap('IRB_BASE', 'IRB_J1', 2) > 0, '底座 ↔ 回转座 有重叠');
  T(overlap('IRB_J1', 'IRB_J2_ARM', 1) > 0 && overlap('IRB_J1', 'IRB_J2_ARM', 2) > 0, '回转座 ↔ 大臂 有重叠');
  T(overlap('IRB_J2_ARM', 'IRB_J3_FORE', 1) > 0 && overlap('IRB_J2_ARM', 'IRB_J3_FORE', 2) > 0, '大臂 ↔ 小臂（肘部）有重叠');
  T(overlap('IRB_J3_FORE', 'IRB_J4_WRIST', 1) > -1e-3 && overlap('IRB_J3_FORE', 'IRB_J4_WRIST', 2) > -1e-3, '小臂 ↔ 腕壳 贴合（无断缝）');
  T(overlap('IRB_J4_WRIST', 'IRB_J6_FLANGE', 2) > 0, '腕壳 ↔ 法兰 有重叠（不脱开）');

  // ⑥ 左右对称（关于 J1 局部 x=0）。STL 的小臂外侧有电缆座，本身就带几毫米不对称，阈值放到 10 mm
  for (const n of ['IRB_J2_ARM', 'IRB_J3_FORE', 'IRB_J4_WRIST', 'IRB_J6_FLANGE']) {
    const p = P[n];
    const dx = Math.abs((p.max[0] - R.base[0]) + (p.min[0] - R.base[0])) * 1000 / k;
    T(dx < 10, `${n} 左右对称偏差 ${f3(dx)} mm`);
  }

  // ⑦ 关键尺寸（对照 ABB IRB 1200-5/0.9 实机：J1→J2 402 / J2→J3 448 / J3→腕 451 / 腕→法兰 83）
  const d = (a, c) => Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z) * 1000 / k;
  T(Math.abs(d(R.jp.RIG_J1, R.jp.RIG_J2) - 402) < 12, `J1→J2 = ${d(R.jp.RIG_J1, R.jp.RIG_J2).toFixed(1)} mm（404~410 为原骨架值）`);
  T(Math.abs(d(R.jp.RIG_J2, R.jp.RIG_J3) - 448) < 12, `J2→J3 = ${d(R.jp.RIG_J2, R.jp.RIG_J3).toFixed(1)} mm`);
  const dir = d(R.jp.RIG_J3, R.jp.RIG_J4);
  T(dir > 430 && dir < 470, `J3→腕心 = ${dir.toFixed(1)} mm`);

  // ⑧ 面数 / 顶点
  const n = Object.keys(P).length;
  const verts = Object.values(P).reduce((s, x) => s + x.verts, 0);
  T(n === 8, `构件 ${n} 个 / 顶点 ${(verts / 1000).toFixed(1)}k`);

  // ⑨ 无 JS 报错
  T(errs.length === 0, errs.length ? `JS 报错：${errs[0]}` : '无 JS 报错');

  console.log('=== 几何 ===');
  console.log(`J1 原点 ${R.base.map(x => x.toFixed(3)).join(', ')}  缩放 ${k.toFixed(3)}`);
  console.log(`底面对台面 ${R.tableY != null ? f3((P.IRB_BASE.min[1] - R.tableY) * 1000 / k) + ' mm' : '（未测到台面）'}` +
    `  法兰面对 J6 ${f3((fz - R.jp.RIG_J6.z) * 1000 / k)} mm`);
  console.log('=== 判定 ===');
  for (const s of ok) console.log(' ✓', s);
  for (const s of bad) console.log(' ✗', s);
  console.log(bad.length ? `\n✗ ${bad.length} 项不通过` : '\n✓ 全部通过');
  await b.close(); server.close();
  process.exit(bad.length ? 1 : 0);
})();
