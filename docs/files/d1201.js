/* 流程九 · 末端方形区域定位（第 91 轮）
 * 高度图只给 y 不给归属，容易误判。这里改成：每个格点同时输出「顶面 y + 命中件名(缩写)」，
 * 并列出该区域附近所有零件（名称/世界包围盒/visible），据此判断方形凹坑到底是谁的几何、
 * 四个内壁在哪，从而确定盒子应该停在哪。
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
  await pg.evaluate(() => { const v = window.__twin; v.setAnimationPlaying(false); if (v.mixer) v.mixer.setTime(0); v.root.updateMatrixWorld(true); });
  await new Promise(r => setTimeout(r, 500));

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    const f = n => (+n).toFixed(4);
    const L = [];
    const bbOf = o => new THREE.Box3().setFromObject(o);

    /* 1) 区域附近零件清单 */
    L.push('===== 区域附近零件（x 0.6~1.2 / z 1.1~2.2） =====');
    const rc = new THREE.Raycaster();
    const hits = new Map();                       // name -> {y, x0,x1,z0,z1, n}
    const x0 = 0.62, x1 = 1.16, z0 = 1.16, z1 = 2.10;
    const NX = 28, NZ = 48;
    const grid = [];
    for (let j = 0; j < NZ; j++) {
      const z = z0 + (z1 - z0) * j / (NZ - 1);
      const row = [];
      for (let i = 0; i < NX; i++) {
        const x = x0 + (x1 - x0) * i / (NX - 1);
        rc.set(new THREE.Vector3(x, 2.7, z), new THREE.Vector3(0, -1, 0));
        const hs = rc.intersectObjects(v.scene.children, true).filter(h => h.object.isMesh);
        if (!hs.length) { row.push({ x, z, y: null, n: '' }); continue; }
        // 最近一次「实体」命中：跳过隐藏件
        const h = hs.find(q => q.object.visible) || hs[0];
        const nm = (h.object.userData.cn || h.object.name || '?');
        row.push({ x, z, y: h.point.y, n: nm, vis: h.object.visible });
        const e = hits.get(nm) || { y: 0, n: 0, xmin: 9, xmax: -9, zmin: 9, zmax: -9, vis: true };
        e.y += h.point.y; e.n++;
        e.xmin = Math.min(e.xmin, x); e.xmax = Math.max(e.xmax, x);
        e.zmin = Math.min(e.zmin, z); e.zmax = Math.max(e.zmax, z);
        e.vis = e.vis && h.object.visible;
        hits.set(nm, e);
      }
      grid.push(row);
    }
    [...hits.entries()].sort((a, b2) => b2[1].n - a[1].n).forEach(([nm, e]) => {
      L.push('  ' + nm.padEnd(22) + ' 命中 ' + String(e.n).padStart(4) + ' 次  平均 y=' + (e.y / e.n).toFixed(4) +
        '  x ' + e.xmin.toFixed(3) + '~' + e.xmax.toFixed(3) + '  z ' + e.zmin.toFixed(3) + '~' + e.zmax.toFixed(3) + '  visible=' + e.vis);
    });

    /* 2) 名称图（每个名字取首字母标识，图例在下面） */
    const names = [...hits.keys()].sort((a, b2) => hits.get(b2).n - hits.get(a).n).slice(0, 9);
    const ch = n => names.indexOf(n) >= 0 ? String.fromCharCode(65 + names.indexOf(n)) : '?';
    L.push('');
    L.push('===== 归属图（A..I 见下，. = 无命中） =====');
    L.push('      x: ' + grid[0].map(p => String(Math.round(p.x * 1000)).slice(-3).padStart(4)).join(''));
    grid.forEach(row => {
      L.push('z' + String(Math.round(row[0].z * 1000)).padStart(4) + ':' + row.map(p => p.y === null ? '   .' : '   ' + ch(p.n)).join(''));
    });
    L.push('图例: ' + names.map((n, i) => String.fromCharCode(65 + i) + '=' + n).join('  '));

    /* 3) 高度图（只保留 2000 以上的，方便看台面层级） */
    L.push('');
    L.push('===== 高度图 mm =====');
    L.push('      x: ' + grid[0].map(p => String(Math.round(p.x * 1000)).slice(-3).padStart(4)).join(''));
    grid.forEach(row => {
      L.push('z' + String(Math.round(row[0].z * 1000)).padStart(4) + ':' + row.map(p => p.y === null ? '   .' : String(Math.round(p.y * 1000)).padStart(4)).join(''));
    });

    /* 4) 关键件世界包围盒 */
    L.push('');
    L.push('===== 关键件 =====');
    for (const n of ['工作台_台面01', '工作台_台面04', '工作台_台面09', '工作台_工装78', '工作台_工装149', '工作台_工装140']) {
      const o = v.root.getObjectByName(n) || v.scene.getObjectByName(n);
      if (!o) { L.push(n + ': MISSING'); continue; }
      const bb = bbOf(o);
      L.push(n.padEnd(16) + ' x ' + f(bb.min.x) + '~' + f(bb.max.x) + ' | y ' + f(bb.min.y) + '~' + f(bb.max.y) + ' | z ' + f(bb.min.z) + '~' + f(bb.max.z) + '  visible=' + o.visible);
    }

    /* 5) 传送带运动参数（盒子沿 z 走到哪算终点） */
    L.push('');
    L.push('===== 传送带 =====');
    const belt = v.belt || {};
    L.push('belt keys=' + Object.keys(belt).join(','));
    L.push('baseZ=' + f(belt.baseZ) + ' zStart=' + belt.zStart + ' zEnd=' + belt.zEnd + ' travel=' + f(belt.travel) + ' speed=' + belt.speed + ' paused=' + belt.paused);
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
