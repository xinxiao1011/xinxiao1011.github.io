// 精确分析工装45的三角形几何：找出顶面区域和凹槽区域
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9188, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9188/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => { const v = window.__twin; v.setAnimationPlaying(false); if (v.mixer) v.mixer.setTime(0); v.root.updateMatrixWorld(true); });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE;
    const v = window.__twin;
    const L = [];
    const f = n => (+n).toFixed(4);
    const o = v.root.getObjectByName('工作台_工装45');
    if (!o) return 'NOT FOUND';
    const geo = o.geometry;
    const pos = geo.attributes.position;
    const idx = geo.index;
    const mw = o.matrixWorld;

    // 每个三角形的三个顶点转世界坐标，记录三角形重心和法线朝上的三角形
    const v3 = new THREE.Vector3();
    const tris = [];
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t++) {
      const a = idx ? idx.getX(t*3) : t*3;
      const bb = idx ? idx.getX(t*3+1) : t*3+1;
      const c = idx ? idx.getX(t*3+2) : t*3+2;
      const pa = v3.fromBufferAttribute(pos, a).applyMatrix4(mw);
      const pb = v3.fromBufferAttribute(pos, bb).applyMatrix4(mw);
      const pc = v3.fromBufferAttribute(pos, c).applyMatrix4(mw);
      const cx = (pa.x+pb.x+pc.x)/3, cy = (pa.y+pb.y+pc.y)/3, cz = (pa.z+pb.z+pc.z)/3;
      // 法线
      const ux = pb.x-pa.x, uy = pb.y-pa.y, uz = pb.z-pa.z;
      const wx = pc.x-pa.x, wy = pc.y-pa.y, wz = pc.z-pa.z;
      const nx = uy*wz-uz*wy, ny = uz*wx-ux*wz, nz = ux*wy-uy*wx;
      const nl = Math.sqrt(nx*nx+ny*ny+nz*nz) || 1;
      const upDot = ny / nl; // 法线与 +y 夹角余弦
      tris.push({ cx, cy, cz, up: upDot });
    }
    L.push('三角形总数=' + tris.length);

    // 分类：法线朝上(顶面) vs 侧面 vs 朝下
    const tops = tris.filter(t => t.up > 0.7);
    const sides = tris.filter(t => Math.abs(t.up) <= 0.7);
    const bottoms = tris.filter(t => t.up < -0.7);
    L.push('顶面三角=' + tops.length + ' 侧面=' + sides.length + ' 底面=' + bottoms.length);

    // 顶面三角形的高度分布（找凹陷）
    const ys = tops.map(t => t.cy);
    const ymax = Math.max(...ys);
    const ymin = Math.min(...ys);
    L.push('顶面 y 范围=[' + f(ymin) + ',' + f(ymax) + ']');
    // 分桶
    const buckets = {};
    for (const t of tops) {
      const b = Math.round((ymax - t.cy) / 0.01);
      buckets[b] = (buckets[b] || 0) + 1;
    }
    L.push('顶面高度桶(相对板顶下降cm→三角数): ' + JSON.stringify(buckets));

    // 打印顶面三角形的 xz 分布热图（区分高度）
    const x0 = 0.2344, x1 = 0.5975, z0 = -0.2263, z1 = 0.4703;
    const NX = 40, NZ = 48;
    const grid = Array.from({length: NZ+1}, () => Array(NX+1).fill(null));
    for (const t of tops) {
      const ix = Math.round((t.cx - x0) / (x1-x0) * NX);
      const iz = Math.round((t.cz - z0) / (z1-z0) * NZ);
      if (ix<0||ix>NX||iz<0||iz>NZ) continue;
      if (grid[iz][ix] == null || t.cy > grid[iz][ix]) grid[iz][ix] = t.cy;
    }
    L.push('--- 顶面高度图 (z:上=min下=max, x:左=min右=max, #=板顶 -=凹) ---');
    for (let iz = 0; iz <= NZ; iz++) {
      let row = '';
      for (let ix = 0; ix <= NX; ix++) {
        const y = grid[iz][ix];
        if (y == null) { row += ' '; continue; }
        const d = ymax - y;
        if (d < 0.008) row += '#';
        else if (d < 0.03) row += '-';
        else row += '=';
      }
      L.push(row);
    }

    return L.join('\n');
  });
  fs.writeFileSync(path.join(ROOT, '_checks/slot45_geo.txt'), out);
  console.log(out);
  await b.close(); server.close();
})();
