// 探测工装45板面高度分布，找出方形凹槽/空位的精确位置
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9186, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9186/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => { const v = window.__twin; v.setAnimationPlaying(false); if (v.mixer) v.mixer.setTime(0); v.root.updateMatrixWorld(true); });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE;
    const v = window.__twin;
    const L = [];
    const f = n => (+n).toFixed(4);
    const o = v.root.getObjectByName('工作台_工装45');
    if (!o) return 'NOT FOUND';

    // 收集工装45下所有 mesh 及其三角形
    const meshes = [];
    o.traverse(x => { if (x.isMesh) meshes.push(x); });
    L.push('工装45 child meshes: ' + meshes.length);
    for (const m of meshes) {
      const bb = new THREE.Box3().setFromObject(m);
      L.push(`  ${m.name} type=${m.type} geo=${m.geometry.type} verts=${m.geometry.attributes.position ? m.geometry.attributes.position.count : 0}`);
    }

    // 在板面 xz 范围打网格射线，测每个格子顶部高度（最高 y）
    const bb = new THREE.Box3().setFromObject(o);
    const x0 = bb.min.x, x1 = bb.max.x, z0 = bb.min.z, z1 = bb.max.z;
    L.push(`BB min=(${f(x0)},${f(bb.min.y)},${f(z0)}) max=(${f(x1)},${f(bb.max.y)},${f(z1)})`);

    // 用 raycaster 从上方往下打，找每个采样点的最高交点 y
    const raycaster = new THREE.Raycaster();
    const meshesAll = v.meshes.filter(m => { let p = m; while (p) { if (p === o) return true; p = p.parent; } return false; });
    L.push('meshes under 45: ' + meshesAll.length);

    // 网格 24x24
    const NX = 24, NZ = 24;
    const grid = [];
    const down = new THREE.Vector3(0, -1, 0);
    for (let ix = 0; ix <= NX; ix++) {
      for (let iz = 0; iz <= NZ; iz++) {
        const px = x0 + (x1 - x0) * ix / NX;
        const pz = z0 + (z1 - z0) * iz / NZ;
        raycaster.set(new THREE.Vector3(px, bb.max.y + 2, pz), down);
        raycaster.far = 10;
        const hits = raycaster.intersectObjects(meshesAll, false);
        // 取第一个（最高）属于工装45的点
        let top = null;
        for (const h of hits) {
          let p = h.object; let under = false;
          while (p) { if (p === o) { under = true; break; } p = p.parent; }
          if (under) { top = h.point.y; break; }
        }
        grid.push({ ix, iz, px, pz, y: top });
      }
    }

    // 找高度分布：最高面（板面顶）和凹陷区
    let ymax = -Infinity;
    for (const g of grid) if (g.y != null && g.y > ymax) ymax = g.y;
    L.push('板面最高 y=' + f(ymax));
    // 打印高度热图（用字符表示相对高度）
    const rows = [];
    for (let iz = 0; iz <= NZ; iz++) {
      let row = '';
      for (let ix = 0; ix <= NX; ix++) {
        const g = grid.find(c => c.ix === ix && c.iz === iz);
        if (g.y == null) { row += '  '; continue; }
        const d = ymax - g.y;
        if (d < 0.005) row += '#';        // 板面
        else if (d < 0.02) row += '+';     // 略低
        else if (d < 0.05) row += '.';     // 凹槽底部
        else row += 'o';                   // 更低
      }
      rows.push(row);
    }
    L.push('--- HEATMAP (z 从 min 到 max 自上而下, x 从 min 到 max 左→右, #=板面 +=略低 .=凹槽 o=深坑) ---');
    L.push(...rows);

    // 找出凹槽区域（y 比板面低 0.02~0.1 的连通区域中心）
    const slots = grid.filter(g => g.y != null && (ymax - g.y) > 0.015 && (ymax - g.y) < 0.15);
    if (slots.length) {
      const cx = slots.reduce((s, g) => s + g.px, 0) / slots.length;
      const cz = slots.reduce((s, g) => s + g.pz, 0) / slots.length;
      const sy = slots.reduce((s, g) => s + g.y, 0) / slots.length;
      L.push('凹槽区中心=(' + f(cx) + ',' + f(sy) + ',' + f(cz) + ') 采样点数=' + slots.length);
      L.push('凹槽区 x范围=[' + f(Math.min(...slots.map(g=>g.px))) + ',' + f(Math.max(...slots.map(g=>g.px))) + '] z范围=[' + f(Math.min(...slots.map(g=>g.pz))) + ',' + f(Math.max(...slots.map(g=>g.pz))) + ']');
      L.push('凹槽底部平均 y=' + f(sy));
    }

    return L.join('\n');
  });
  fs.writeFileSync(path.join(ROOT, '_checks/slot45.txt'), out);
  console.log(out);
  await b.close(); server.close();
})();
