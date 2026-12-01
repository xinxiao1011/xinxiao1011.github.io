// 精确分析工装45朝上三角形：区分顶面边框(高)与内腔底面(低)，定位空位
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9190, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9190/index.html?v=' + Date.now(), { waitUntil: 'load' });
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

    const tops = [];
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t++) {
      const a = idx.getX(t*3), bb = idx.getX(t*3+1), c = idx.getX(t*3+2);
      const pa = v3.fromBufferAttribute(pos, a).applyMatrix4(mw).clone();
      const pb = v3.fromBufferAttribute(pos, bb).applyMatrix4(mw).clone();
      const pc = v3.fromBufferAttribute(pos, c).applyMatrix4(mw).clone();
      const cx = (pa.x+pb.x+pc.x)/3, cy = (pa.y+pb.y+pc.y)/3, cz = (pa.z+pb.z+pc.z)/3;
      const e1 = pb.clone().sub(pa), e2 = pc.clone().sub(pa);
      const n = e1.clone().cross(e2).normalize();
      if (n.y > 0.5) tops.push({ cx, cy, cz });
    }

    // 高度直方图
    const ys = tops.map(t => t.cy);
    const ymax = Math.max(...ys), ymin = Math.min(...ys);
    L.push('朝上面 y范围=[' + f(ymin) + ',' + f(ymax) + '] 差=' + f(ymax-ymin));
    // 分桶看分布
    const nb = 10;
    const hist = Array(nb).fill(0);
    for (const y of ys) {
      let b = Math.floor((y - ymin) / (ymax - ymin + 1e-9) * nb);
      if (b >= nb) b = nb - 1;
      hist[b]++;
    }
    L.push('高度直方图(低→高): ' + hist.join(', '));

    // 按高度分两层：高 = 顶面边框(>ymax-0.02)，低 = 内腔底(<ymax-0.02)
    const threshold = ymax - 0.02;
    const high = tops.filter(t => t.cy >= threshold);
    const low = tops.filter(t => t.cy < threshold);
    L.push('高层(边框顶)=' + high.length + ' 低层(内腔底)=' + low.length);

    const x0 = 0.2344, x1 = 0.5975, z0 = -0.2263, z1 = 0.4703;
    const NX = 44, NZ = 52;
    const plot = (list, label, chHigh, chLow) => {
      const grid = Array.from({length: NZ+1}, () => Array(NX+1).fill(' '));
      for (const t of list) {
        const ix = Math.round((t.cx - x0)/(x1-x0)*NX);
        const iz = Math.round((t.cz - z0)/(z1-z0)*NZ);
        if (ix>=0&&ix<=NX&&iz>=0&&iz<=NZ) grid[iz][ix] = t.cy >= threshold ? chHigh : chLow;
      }
      L.push('--- ' + label + ' (H=边框顶, L=内腔底, .=空) ---');
      for (let iz = 0; iz <= NZ; iz++) {
        let row = '';
        for (let ix = 0; ix <= NX; ix++) row += grid[iz][ix] === ' ' ? '.' : grid[iz][ix];
        L.push(row);
      }
    };
    plot(tops, '工装45顶面结构', 'H', 'L');

    // 内腔底（低层）的中心与范围 —— 这就是"空位"放盒子的位置
    if (low.length) {
      const xs = low.map(t=>t.cx), zs = low.map(t=>t.cz);
      const lx0 = Math.min(...xs), lx1 = Math.max(...xs), lz0 = Math.min(...zs), lz1 = Math.max(...zs);
      L.push('内腔底 x=[' + f(lx0) + ',' + f(lx1) + '] z=[' + f(lz0) + ',' + f(lz1) + ']');
      const cy0 = Math.min(...low.map(t=>t.cy));
      L.push('内腔底中心=(' + f((lx0+lx1)/2) + ',' + f(cy0) + ',' + f((lz0+lz1)/2) + ')');
      L.push('内腔尺寸 x=' + f(lx1-lx0) + ' z=' + f(lz1-lz0));
    }
    // 高层（边框顶）的中心与范围
    if (high.length) {
      const xs = high.map(t=>t.cx), zs = high.map(t=>t.cz);
      L.push('边框顶 x=[' + f(Math.min(...xs)) + ',' + f(Math.max(...xs)) + '] z=[' + f(Math.min(...zs)) + ',' + f(Math.max(...zs)) + ']');
    }

    return L.join('\n');
  });
  fs.writeFileSync(path.join(ROOT, '_checks/slot45_tops.txt'), out);
  console.log(out);
  await b.close(); server.close();
})();
