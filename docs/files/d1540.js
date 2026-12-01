// 分析工装45侧面三角形，理解它是盒状托盘还是平板，找出内腔开口
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9189, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9189/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => { const v = window.__twin; v.setAnimationPlaying(false); if (v.mixer) v.mixer.setTime(0); v.root.updateMatrixWorld(true); });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE;
    const v = window.__twin;
    const L = [];
    const f = n => (+n).toFixed(4);
    const o = v.root.getObjectByName('工作台_工装45');
    const geo = o.geometry;
    const pos = geo.attributes.position;
    const idx = geo.index;
    const mw = o.matrixWorld;
    const v3 = new THREE.Vector3();

    // 收集所有三角形重心 + 法线方向
    const tris = [];
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t++) {
      const a = idx.getX(t*3), bb = idx.getX(t*3+1), c = idx.getX(t*3+2);
      const pa = v3.fromBufferAttribute(pos, a).applyMatrix4(mw).clone();
      const pb = v3.fromBufferAttribute(pos, bb).applyMatrix4(mw).clone();
      const pc = v3.fromBufferAttribute(pos, c).applyMatrix4(mw).clone();
      const cx = (pa.x+pb.x+pc.x)/3, cy = (pa.y+pb.y+pc.y)/3, cz = (pa.z+pb.z+pc.z)/3;
      const e1 = pb.clone().sub(pa), e2 = pc.clone().sub(pa);
      const n = e1.clone().cross(e2).normalize();
      tris.push({ cx, cy, cz, nx: n.x, ny: n.y, nz: n.z, pa, pb, pc });
    }

    // 顶点高度分布
    const ys = tris.map(t => t.cy);
    const ymin = Math.min(...ys), ymax = Math.max(...ys);
    L.push('三角重心 y范围=[' + f(ymin) + ',' + f(ymax) + ']');

    // 按法线方向分类（更宽松）
    const topish = tris.filter(t => t.ny > 0.5);     // 朝上
    const botish = tris.filter(t => t.ny < -0.5);    // 朝下
    const sideish = tris.filter(t => Math.abs(t.ny) <= 0.5); // 侧面
    L.push('朝上=' + topish.length + ' 朝下=' + botish.length + ' 侧面=' + sideish.length);

    // 朝上三角形的 y 高度分布（如果有顶面，看它的凹陷）
    if (topish.length) {
      const tys = topish.map(t => t.cy);
      L.push('朝上面 y: min=' + f(Math.min(...tys)) + ' max=' + f(Math.max(...tys)));
    }

    // 侧面三角形：按高度分层，看每层在 xz 平面的轮廓（是不是个框）
    // 把侧面三角按 y 分三层：低(底部) / 中 / 高(顶部开口边缘)
    const lowY = ymin + (ymax-ymin)*0.25, highY = ymin + (ymax-ymin)*0.75;
    const lowSides = sideish.filter(t => t.cy < lowY);
    const highSides = sideish.filter(t => t.cy > highY);
    const midSides = sideish.filter(t => t.cy >= lowY && t.cy <= highY);
    L.push('侧面分三层: 低=' + lowSides.length + ' 中=' + midSides.length + ' 高=' + highSides.length);

    // 打印高层（开口边缘）三角形的 xz 分布 —— 这就是"空位"的轮廓
    const x0 = 0.2344, x1 = 0.5975, z0 = -0.2263, z1 = 0.4703;
    const NX = 44, NZ = 52;
    const plot = (list, label) => {
      const grid = Array.from({length: NZ+1}, () => Array(NX+1).fill(false));
      for (const t of list) {
        const ix = Math.round((t.cx - x0)/(x1-x0)*NX);
        const iz = Math.round((t.cz - z0)/(z1-z0)*NZ);
        if (ix>=0&&ix<=NX&&iz>=0&&iz<=NZ) grid[iz][ix] = true;
      }
      L.push('--- ' + label + ' 轮廓(z上min下max, x左min右max) ---');
      for (let iz = 0; iz <= NZ; iz++) {
        let row = '';
        for (let ix = 0; ix <= NX; ix++) row += grid[iz][ix] ? '#' : '.';
        L.push(row);
      }
    };
    plot(highSides, '高侧面(开口边缘)');
    plot(lowSides, '低侧面(底部)');

    // 找开口边缘的包围盒中心
    if (highSides.length) {
      const xs = highSides.map(t=>t.cx), zs = highSides.map(t=>t.cz);
      L.push('开口边缘 x=[' + f(Math.min(...xs)) + ',' + f(Math.max(...xs)) + '] z=[' + f(Math.min(...zs)) + ',' + f(Math.max(...zs)) + ']');
      L.push('开口中心=(' + f((Math.min(...xs)+Math.max(...xs))/2) + ', y=' + f(ymax) + ', ' + f((Math.min(...zs)+Math.max(...zs))/2) + ')');
    }

    return L.join('\n');
  });
  fs.writeFileSync(path.join(ROOT, '_checks/slot45_box.txt'), out);
  console.log(out);
  await b.close(); server.close();
})();
