/* 红外线传感器装配自检（第 94 轮，第 95 轮改：厚夹块换成蓝色折弯支架）
 *  ① 5 个件（筒身/螺母/透镜电缆/尾盖/LED）逐件与场景里其它零件做 AABB 相交检查；
 *  ② 筒身下缘 vs 轨面、筒身/螺母 vs 气缸右缘的净间隙；
 *  ③ 尺寸复核：筒身 Φ18×60、螺母对边 24、尾盖 Φ15。
 *  支架（js/bluebracket.js）另有 tools/qa/check_bluebrackets.js 专门自检。
 * 只算 AABB 相交（这些件都是块/柱，AABB 足够；电缆是管状，单独按端点判定）。
 */
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 900));

  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const f = n => (typeof n === 'number' ? n.toFixed(4) : String(n));
    const mm = n => (n * 1000).toFixed(1);
    const bbOf = o => new THREE.Box3().setFromObject(o);

    // 附近所有 GLB 零件（排除本模块自己、排除不可见的合批代理）
    const others = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry || o.visible === false) return;
      if (o.name.startsWith('红外线传感器')) return;
      const bb = bbOf(o);
      if (bb.max.y < 1.9 || bb.min.y > 2.12) return;
      if (bb.max.z < 1.7 || bb.min.z > 2.2) return;
      others.push({ n: o.name || '?', bb });
    });

    let worstAll = null;
    for (const s of v.irSensors) {
      L.push('=== ' + s.cyl + ' ===');
      for (const [key, m] of Object.entries(s.meshes)) {
        if (!m) continue;
        const mb = bbOf(m);
        const sz = mb.getSize(new THREE.Vector3());
        // 逐件相交
        let worst = 0, who = '';
        for (const o of others) {
          const ix = Math.min(mb.max.x, o.bb.max.x) - Math.max(mb.min.x, o.bb.min.x);
          const iy = Math.min(mb.max.y, o.bb.max.y) - Math.max(mb.min.y, o.bb.min.y);
          const iz = Math.min(mb.max.z, o.bb.max.z) - Math.max(mb.min.z, o.bb.min.z);
          if (ix > 0 && iy > 0 && iz > 0) {
            const d = Math.min(ix, iy, iz);
            if (d > worst) { worst = d; who = o.n; }
          }
        }
        if (worst > 0.0004) L.push('  ✗ ' + key + ' 与 ' + who + ' 相交 ' + mm(worst) + ' mm');
        else if (worst > 0) L.push('  ! ' + key + ' 与 ' + who + ' 贴合 ' + mm(worst) + ' mm');
        if (!worstAll || worst > worstAll.d) worstAll = { d: worst, key, who: who || '-', cyl: s.cyl };
        L.push('    ' + key.padEnd(6) + ' 尺寸 ' + mm(sz.x) + '×' + mm(sz.y) + '×' + mm(sz.z) + ' mm');
      }
      // 关键间隙
      const body = bbOf(s.meshes.body);
      const beam = bbOf(v.root.getObjectByName('工作台_工装63'));
      L.push('    筒身下缘 ' + f(body.min.y) + ' vs 轨面 ' + f(beam.max.y) + ' → 间隙 ' + mm(body.min.y - beam.max.y) + ' mm');
      const brk = v.blueBrackets && v.blueBrackets.find(x => x.part.indexOf(s.cyl) >= 0);
      if (brk) {
        const pb = bbOf(brk.meshes.blue);
        L.push('    蓝色支架立板 z ' + f(pb.min.z) + '~' + f(pb.max.z) + ' / 顶 ' + f(pb.max.y) +
          '，螺母 z ' + f(bbOf(s.meshes.nut).min.z) + '~' + f(bbOf(s.meshes.nut).max.z));
      }
      const cylNode = v.root.getObjectByName(s.cyl === '气缸 1' ? '工作台_工装33' : s.cyl === '气缸 2' ? '工作台_工装31' : '工作台_工装32');
      const cb = bbOf(cylNode);
      L.push('    筒身左缘 ' + f(bbOf(s.meshes.body).min.x) + ' vs 气缸右缘 ' + f(cb.max.x) + ' → 间隙 ' + mm(bbOf(s.meshes.body).min.x - cb.max.x) + ' mm');
      L.push('    螺母左缘 ' + f(bbOf(s.meshes.nut).min.x) + ' → 间隙 ' + mm(bbOf(s.meshes.nut).min.x - cb.max.x) + ' mm');
    }
    L.push('---');
    L.push('最差：' + worstAll.cyl + ' 的 ' + worstAll.key + ' 对 ' + worstAll.who + ' = ' + mm(worstAll.d) + ' mm');
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
