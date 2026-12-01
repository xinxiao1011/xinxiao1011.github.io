/* 第 142 轮 · 探针 U：把「摄像头支架（结构铝）」在腕部附近那一段的形状打成 ASCII 体素图
 *
 * 输出两张图（10 mm 一格）：
 *   ① (x, y) 俯视剖面，只统计 |z − 0.76| < 0.06 的三角面
 *   ② (y, z) 侧视剖面，只统计 |x − 1.05| < 0.05 的三角面
 * 用 '#' 表示该格内有铝型材表面。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9735;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 600000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    v.scene.updateMatrixWorld(true);

    /* 收集 结构铝 在这一带的三角面重心（世界） */
    const pts = [];
    const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible || !/结构铝/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index, m = o.matrixWorld;
      const nt = idx ? idx.count / 3 : pos.count / 3;
      for (let t = 0; t < nt; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        A.fromBufferAttribute(pos, i0).applyMatrix4(m);
        B.fromBufferAttribute(pos, i1).applyMatrix4(m);
        C.fromBufferAttribute(pos, i2).applyMatrix4(m);
        const g0 = A.clone().add(B).add(C).multiplyScalar(1 / 3);
        if (g0.x > 0.90 && g0.x < 1.30 && g0.y > 2.30 && g0.y < 3.10 && g0.z > 0.50 && g0.z < 1.05) pts.push([g0.x, g0.y, g0.z]);
        /* 也用三个顶点（三角面可能很大） */
        for (const p of [A, B, C]) if (p.x > 0.90 && p.x < 1.30 && p.y > 2.30 && p.y < 3.10 && p.z > 0.50 && p.z < 1.05) pts.push([p.x, p.y, p.z]);
      }
    });

    const step = 0.01;
    const map1 = new Map();   // (x,y)  z 带
    const map2 = new Map();   // (y,z)  x 带
    for (const [x, y, z] of pts) {
      if (Math.abs(z - 0.76) < 0.06) {
        const k = `${Math.floor(x / step)},${Math.floor(y / step)}`;
        map1.set(k, (map1.get(k) || 0) + 1);
      }
      if (Math.abs(x - 1.05) < 0.05) {
        const k = `${Math.floor(y / step)},${Math.floor(z / step)}`;
        map2.set(k, (map2.get(k) || 0) + 1);
      }
    }
    /* 打印 */
    const draw = (map, r0, c0, nr, nc, flipR, label) => {
      const lines = [label];
      for (let i = 0; i < nr; i++) {
        const ri = flipR ? nr - 1 - i : i;
        let s = '';
        for (let j = 0; j < nc; j++) s += map.has(`${c0 + j},${r0 + ri}`) ? '#' : '.';
        lines.push(`${((r0 + ri) * step).toFixed(2).padStart(5)} ${s}`);
      }
      return lines.join('\n');
    };
    /* map1：x 由 0.90 起（列），y 由 2.45 起（行，倒序打印让上=高 y） */
    const l1 = draw(map1, Math.floor(2.45 / step), Math.floor(0.90 / step), Math.round(0.55 / step), Math.round(0.40 / step), true,
      '   y\\x  ' + '0.90 ──→ 1.30 (10 mm/格)');
    const l2 = draw(map2, Math.floor(2.45 / step), Math.floor(0.55 / step), Math.round(0.60 / step), Math.round(0.45 / step), true,
      '   y\\z  ' + '0.55 ──→ 1.00 (10 mm/格, x=1.05 附近)');
    return { l1, l2, n: pts.length };
  });

  console.log('采样点', out.n);
  console.log(out.l1);
  console.log('');
  console.log(out.l2);
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
