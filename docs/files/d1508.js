/* 第 163 轮 b：分析上层台六个凸台坑位的精确位置 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const THREE = window.__THREE;
    const stage = v.scene.getObjectByName('工作台_工装02') || v.root?.getObjectByName('工作台_工装02');
    const g = stage.geometry;
    const pos = g.attributes.position;
    const idx = g.index;
    const out = {};

    // 遍历所有三角面，收集"朝上"的面（法线 y 分量大），按 y 高度分层统计
    // 先把几何变换到世界（stage.matrix 是单位阵，直接可用）
    const yBuckets = {};
    const faceTops = [];  // 每个朝上面：{y, cx, cz, area}
    const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t*3) : t*3;
      const i1 = idx ? idx.getX(t*3+1) : t*3+1;
      const i2 = idx ? idx.getX(t*3+2) : t*3+2;
      vA.fromBufferAttribute(pos, i0); vB.fromBufferAttribute(pos, i1); vC.fromBufferAttribute(pos, i2);
      const ab = vB.clone().sub(vA), ac = vC.clone().sub(vA);
      const n = ab.cross(ac);
      const area = n.length() * 0.5;
      n.normalize();
      if (n.y > 0.5) {  // 朝上
        const cy = (vA.y+vB.y+vC.y)/3;
        const cx = (vA.x+vB.x+vC.x)/3;
        const cz = (vA.z+vB.z+vC.z)/3;
        const key = cy.toFixed(2);
        if (!yBuckets[key]) yBuckets[key] = { count: 0, area: 0, xs: [], zs: [] };
        yBuckets[key].count++;
        yBuckets[key].area += area;
        yBuckets[key].xs.push(cx); yBuckets[key].zs.push(cz);
        faceTops.push({ y: cy, x: cx, z: cz, area });
      }
    }
    // 汇总每个高度层的 x/z 范围
    const layers = [];
    for (const k of Object.keys(yBuckets).sort()) {
      const bkt = yBuckets[k];
      const xs = bkt.xs, zs = bkt.zs;
      layers.push({ y: k, count: bkt.count, area: +bkt.area.toFixed(4),
        xMin: +Math.min(...xs).toFixed(4), xMax: +Math.max(...xs).toFixed(4),
        zMin: +Math.min(...zs).toFixed(4), zMax: +Math.max(...zs).toFixed(4) });
    }
    out.upwardLayers = layers;

    // 上层台凸台面高度约 2.378，芯片顶面 2.3851。找出凸台面（y 在 2.37~2.38 之间的朝上面）
    const pocketFaces = faceTops.filter(f => f.y > 2.35 && f.y < 2.39);
    // 聚类：按 x/z 网格
    const cells = [];
    const eps = 0.03;
    for (const f of pocketFaces) {
      let found = null;
      for (const c of cells) {
        if (Math.abs(c.x - f.x) < 0.06 && Math.abs(c.z - f.z) < 0.06) { found = c; break; }
      }
      if (found) { found.n++; found.x = (found.x*found.n + f.x)/(found.n+1); found.z = (found.z*found.n + f.z)/(found.n+1); found.area += f.area; }
      else cells.push({ x: f.x, z: f.z, n: 1, area: f.area });
    }
    out.pocketCells = cells.map(c => ({ x: +c.x.toFixed(4), z: +c.z.toFixed(4), n: c.n, area: +c.area.toFixed(4) }))
      .sort((a,b) => a.z - b.z || a.x - b.x);

    return out;
  });
  console.log(JSON.stringify(info, null, 2));
  await b.close();
})();
