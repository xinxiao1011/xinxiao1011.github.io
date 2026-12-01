/* 流程九 · 碰撞块「方形凹槽」精确轮廓（第 91 轮）
 * 碰撞块只有 734 个三角面，直接把顶面（y≈2.0184）投影成 ASCII 俯视图，
 * 5 mm 一格，能看清 U 形槽的开口宽度、槽深、以及盒子应当停在哪一条内壁上。
 */
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1200, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 400));

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    const f = n => (+n).toFixed(4);
    const L = [];
    const o = v.root.getObjectByName('碰撞块') || v.root.getObjectByName('工作台_工装78');
    if (!o) return ['MISSING 碰撞块'];
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    g.computeBoundingBox();
    const bb = g.boundingBox;
    L.push('bbox x ' + f(bb.min.x) + '~' + f(bb.max.x) + ' y ' + f(bb.min.y) + '~' + f(bb.max.y) + ' z ' + f(bb.min.z) + '~' + f(bb.max.z));
    const pos = g.attributes.position;
    const idx = g.index;
    const nTri = idx ? idx.count / 3 : pos.count / 3;
    L.push('三角 ' + nTri);

    /* 顶面高度簇统计 */
    const ys = [];
    for (let i = 0; i < pos.count; i++) ys.push(pos.getY(i));
    const hist = new Map();
    ys.forEach(y => { const k = Math.round(y * 1000); hist.set(k, (hist.get(k) || 0) + 1); });
    L.push('顶点 y 直方图(mm): ' + [...hist.entries()].sort((a, b2) => b2[1] - a[1]).slice(0, 8).map(([k, n]) => k + ':' + n).join('  '));

    /* 顶面三角 → 5mm 栅格：M = 有顶面，空格 = 无 */
    const STEP = 0.005;
    const nx = Math.ceil((bb.max.x - bb.min.x) / STEP) + 1;
    const nz = Math.ceil((bb.max.z - bb.min.z) / STEP) + 1;
    const grid = Array.from({ length: nz }, () => new Array(nx).fill('.'));
    const isTop = y => y > bb.max.y - 0.004;
    const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    for (let t = 0; t < nTri; t++) {
      const ia = idx ? idx.getX(t * 3) : t * 3, ib = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, ic = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      va.fromBufferAttribute(pos, ia); vb.fromBufferAttribute(pos, ib); vc.fromBufferAttribute(pos, ic);
      if (!(isTop(va.y) && isTop(vb.y) && isTop(vc.y))) continue;
      // 光栅化：按包围盒逐格判重心
      const x0 = Math.min(va.x, vb.x, vc.x), x1 = Math.max(va.x, vb.x, vc.x);
      const z0 = Math.min(va.z, vb.z, vc.z), z1 = Math.max(va.z, vb.z, vc.z);
      const i0 = Math.max(0, Math.floor((x0 - bb.min.x) / STEP)), i1 = Math.min(nx - 1, Math.ceil((x1 - bb.min.x) / STEP));
      const j0 = Math.max(0, Math.floor((z0 - bb.min.z) / STEP)), j1 = Math.min(nz - 1, Math.ceil((z1 - bb.min.z) / STEP));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = bb.min.x + i * STEP, pz = bb.min.z + j * STEP;
        // 点是否在三角形内（xz 投影）
        const d1 = (px - vb.x) * (va.z - vb.z) - (va.x - vb.x) * (pz - vb.z);
        const d2 = (px - vc.x) * (vb.z - vc.z) - (vb.x - vc.x) * (pz - vc.z);
        const d3 = (px - va.x) * (vc.z - va.z) - (vc.x - va.x) * (pz - va.z);
        const neg = (d1 < 0) || (d2 < 0) || (d3 < 0), pos2 = (d1 > 0) || (d2 > 0) || (d3 > 0);
        if (!(neg && pos2)) grid[j][i] = '#';
      }
    }

    L.push('');
    L.push('===== 顶视轮廓（# = 顶面 2.0184，. = 无；每格 5mm；列=+x，行=+z） =====');
    L.push('     x→ ' + Array.from({ length: nx }, (_, i) => (i % 10 === 0) ? '|' : ' ').join(''));
    for (let j = 0; j < nz; j++) {
      const z = bb.min.z + j * STEP;
      L.push('z' + String(Math.round(z * 1000)).padStart(4) + ' ' + grid[j].join(''));
    }
    L.push('x 起点 ' + f(bb.min.x) + '，每格 5 mm；行 z 起点 ' + f(bb.min.z));

    /* 槽内壁定位：找中间 z 行上顶面的 x 断点 */
    L.push('');
    L.push('===== 中间几行的顶面区段（x，mm） =====');
    for (const zq of [1.40, 1.45, 1.50, 1.53, 1.55, 1.57, 1.58]) {
      const j = Math.round((zq - bb.min.z) / STEP);
      if (j < 0 || j >= nz) continue;
      const runs = [];
      let s = -1;
      for (let i = 0; i < nx; i++) {
        const on = grid[j][i] === '#';
        if (on && s < 0) s = i;
        if (!on && s >= 0) { runs.push([bb.min.x + s * STEP, bb.min.x + (i - 1) * STEP]); s = -1; }
      }
      if (s >= 0) runs.push([bb.min.x + s * STEP, bb.min.x + (nx - 1) * STEP]);
      L.push('z=' + zq.toFixed(3) + ' → ' + runs.map(([a, b2]) => (a * 1000).toFixed(0) + '~' + (b2 * 1000).toFixed(0)).join('  |  ') + '   （空档 ' +
        runs.slice(1).map((r, k) => ((r[0] - runs[k][1]) * 1000).toFixed(0) + 'mm').join(',') + '）');
    }
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
