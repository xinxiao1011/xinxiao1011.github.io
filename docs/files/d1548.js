// 流程八：搬运走廊净空 + 皮带落点细净空 + FLOW_SCAN 是否实体
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9296, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9296/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const f = (n, d = 4) => +(+n).toFixed(d);
    const mm = n => +(n * 1000).toFixed(1);
    const chain = o => { const a = []; let p = o; while (p && a.length < 4) { a.push(p.name || '(无)'); p = p.parent; } return a.join('<'); };

    // 跑完七段，拿到真实施工完的状态
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 90000) fa.update(0.02);
    v.scene.updateMatrixWorld(true);

    const rc = new T.Raycaster();
    const tg = []; v.scene.traverse(o => { if (o.isMesh && o.visible !== false) tg.push(o); });
    const down = new T.Vector3(0, -1, 0), up = new T.Vector3(0, 1, 0);
    const hitAt = (x, y, z, d, far) => {
      rc.set(new T.Vector3(x, y, z), d); rc.far = far;
      return rc.intersectObjects(tg, false).filter(q => q.distance > 0.0008)[0] || null;
    };

    out.push('=== FLOW_SCAN 状态 ===');
    const scan = v.scene.getObjectByName('FLOW_SCAN');
    if (scan) {
      const sb = new T.Box3().setFromObject(scan);
      out.push(`  visible=${scan.visible}  子件=${scan.children.length}`);
      out.push(`  bbox x[${f(sb.min.x)},${f(sb.max.x)}] y[${f(sb.min.y)},${f(sb.max.y)}] z[${f(sb.min.z)},${f(sb.max.z)}]`);
      out.push(`  material: ${scan.children[0] && scan.children[0].material ? JSON.stringify({
        transparent: scan.children[0].material.transparent,
        opacity: scan.children[0].material.opacity,
        side: scan.children[0].material.side
      }) : '-'}`);
    } else out.push('  未找到');

    // ── 皮带落点细净空 ──
    const BX = 0.961, BZ = 0.760, HALF = 0.0549;   // 盒半宽
    out.push('');
    out.push('=== 皮带落点：盒footprint 四周侧向净空（从盒壁外 1mm 向外打）===');
    [2.0200, 2.0400, 2.0600, 2.0900, 2.1200].forEach(y => {
      const row = [];
      [['+X', new T.Vector3(1, 0, 0), BX + HALF], ['-X', new T.Vector3(-1, 0, 0), BX - HALF],
       ['+Z', new T.Vector3(0, 0, 1), BZ + HALF], ['-Z', new T.Vector3(0, 0, -1), BZ - HALF]].forEach(([t, d, edge]) => {
        const o = t.includes('X') ? new T.Vector3(edge, y, BZ) : new T.Vector3(BX, y, edge);
        const h = hitAt(o.x, o.y, o.z, d, 0.30);
        row.push(`${t} ${h ? mm(h.distance) + '(' + chain(h.object) + ')' : '>300'}`);
      });
      out.push(`  y=${f(y)}  ${row.join('  ')}`);
    });

    out.push('');
    out.push('=== 皮带落点：俯视下射线细网（20mm 格，看带面边界与凸起）===');
    out.push('        ' + ['x', 0.86, 0.90, 0.94, 0.96, 0.98, 1.02, 1.06].map(v => String(v).padStart(7)).join(''));
    [0.66, 0.70, 0.72, 0.74, 0.78, 0.82, 0.86].forEach(z => {
      const row = [0.86, 0.90, 0.94, 0.96, 0.98, 1.02, 1.06].map(x => {
        const h = hitAt(x, 3.20, z, down, 1.6);
        return (h ? (3.20 - h.distance).toFixed(3) : ' --- ').padStart(7);
      });
      out.push(`z=${String(z).padStart(5)} ` + row.join(''));
    });

    // ── 搬运走廊：固定台盒 → 皮带，直线上的最高实体 ──
    out.push('');
    out.push('=== 搬运走廊高程（固定台盒心 → 皮带落点，直线每 4% 一点，从 3.40 向下打）===');
    const A = [0.4165, 0.1233], B = [0.961, 0.760];
    let worst = -9, worstAt = null, worstName = '';
    for (let i = 0; i <= 25; i++) {
      const t = i / 25;
      const x = A[0] + (B[0] - A[0]) * t, z = A[1] + (B[1] - A[1]) * t;
      const h = hitAt(x, 3.40, z, down, 1.9);
      const y = h ? 3.40 - h.distance : NaN;
      if (!isNaN(y) && y > worst) { worst = y; worstAt = [x, z]; worstName = chain(h.object); }
    }
    out.push(`  沿线最高实体 ${f(worst)} @ (${f(worstAt[0])}, ${f(worstAt[1])}) ${worstName}`);
    out.push('  明细：');
    for (let i = 0; i <= 25; i += 5) {
      const t = i / 25;
      const x = A[0] + (B[0] - A[0]) * t, z = A[1] + (B[1] - A[1]) * t;
      const h = hitAt(x, 3.40, z, down, 1.9);
      out.push(`    ${(t * 100).toFixed(0).padStart(3)}%  (${f(x, 3)}, ${f(z, 3)}) 顶 ${h ? f(3.40 - h.distance) + ' ' + chain(h.object) : '无'}`);
    }

    // ── 走廊两侧 ±90mm 的净空（盒宽 110 + 爪外廓 205）──
    out.push('');
    out.push('=== 走廊 ±102mm（爪外廓半径）扫掠，找最高实体 ===');
    let w2 = -9, w2at = null;
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const cx = A[0] + (B[0] - A[0]) * t, cz = A[1] + (B[1] - A[1]) * t;
      const dx = B[0] - A[0], dz = B[1] - A[1], len = Math.hypot(dx, dz);
      const nx = -dz / len, nz = dx / len;   // 法向
      for (const s of [-0.102, -0.05, 0, 0.05, 0.102]) {
        const x = cx + nx * s, z = cz + nz * s;
        const h = hitAt(x, 3.40, z, down, 1.9);
        const y = h ? 3.40 - h.distance : NaN;
        if (!isNaN(y) && y > w2) { w2 = y; w2at = [x, z]; }
      }
    }
    out.push(`  最高实体 ${f(w2)} @ (${f(w2at[0])}, ${f(w2at[1])})`);

    // ── 回到末端放置台的走廊 ──
    out.push('');
    out.push('=== 皮带 → 末端放置台（-0.193, 0.959）走廊最高实体 ===');
    const C = [-0.193, 0.959];
    let w3 = -9, w3at = null;
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const x = B[0] + (C[0] - B[0]) * t, z = B[1] + (C[1] - B[1]) * t;
      const h = hitAt(x, 3.40, z, down, 1.9);
      const y = h ? 3.40 - h.distance : NaN;
      if (!isNaN(y) && y > w3) { w3 = y; w3at = [x, z]; }
    }
    out.push(`  最高实体 ${f(w3)} @ (${f(w3at[0])}, ${f(w3at[1])})`);
    return out.join('\n');
  });
  console.log(L);
  await b.close(); server.close();
})();
