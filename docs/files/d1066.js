// 流程八：搬运走廊「顶面 2.10~2.90 之间」的实体普查（含 BATCH 大件，用射线而非 bbox）
// 判断标准：盒底在搬运高度是 2.1538、盖顶 2.2900、爪顶 2.2737 —— 它们都必须低于沿线最高实体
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
  await new Promise(r => server.listen(9314, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9314/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1000);

  const L = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const f = (n, d = 4) => +(+n).toFixed(d);
    const chain = o => { const a = []; let p = o; while (p && a.length < 3) { a.push(p.name || '(无)'); p = p.parent; } return a.join('<'); };

    // 把盒/盖/件全部藏起来，只留静态场景
    fa.reset();
    fa.box.visible = false; if (fa.lid) fa.lid.visible = false;
    if (fa.heat) fa.heat.visible = false; if (fa.chip) fa.chip.visible = false;
    if (fa.tool) fa.tool.visible = false; if (fa.vac) fa.vac.visible = false;
    v.scene.updateMatrixWorld(true);

    const rc = new T.Raycaster();
    const tg = []; v.scene.traverse(o => { if (o.isMesh && o.visible !== false) tg.push(o); });
    const down = new T.Vector3(0, -1, 0);
    const topAt = (x, z) => {
      rc.set(new T.Vector3(x, 3.40, z), down); rc.far = 1.9;
      const h = rc.intersectObjects(tg, false).filter(q => q.distance > 0.0008)[0];
      return h ? { y: 3.40 - h.distance, n: chain(h.object) } : null;
    };

    // 走廊：固定台盒心 → 传送带落点；盒足迹 110×110，爪外廓 205 → 取 ±105 mm 带
    const A = [0.4165, 0.1233], B = [0.961, 0.760];
    out.push('=== 走廊带（±105 mm，20 mm 格）里「顶面 > 2.10」的实体 ===');
    const found = new Map();
    let maxTop = -9, maxAt = null;
    const dx = B[0] - A[0], dz = B[1] - A[1], len = Math.hypot(dx, dz);
    const nx = -dz / len, nz = dx / len;
    for (let t = 0; t <= 1.0001; t += 0.02) {
      for (let s = -0.105; s <= 0.1051; s += 0.02) {
        const x = +(A[0] + dx * t + nx * s).toFixed(3);
        const z = +(A[1] + dz * t + nz * s).toFixed(3);
        const h = topAt(x, z);
        if (!h) continue;
        if (h.y > maxTop) { maxTop = h.y; maxAt = [x, z, h.n]; }
        if (h.y > 2.10) {
          const k = h.n + ' @' + h.y.toFixed(3);
          if (!found.has(k)) found.set(k, { n: 0, minx: 9, maxx: -9, minz: 9, maxz: -9 });
          const r = found.get(k);
          r.n++; r.minx = Math.min(r.minx, x - 0.01); r.maxx = Math.max(r.maxx, x + 0.01);
          r.minz = Math.min(r.minz, z - 0.01); r.maxz = Math.max(r.maxz, z + 0.01);
        }
      }
    }
    if (!found.size) out.push('  （无，整条走廊带最高只有 2.10 以下的板面）');
    for (const [k, r] of found) out.push(`  ${k}   覆盖 x[${f(r.minx, 3)},${f(r.maxx, 3)}] z[${f(r.minz, 3)},${f(r.maxz, 3)}]  采样 ${r.n}`);
    out.push(`  走廊带最高实体 ${f(maxTop)} @ (${maxAt[0]}, ${maxAt[1]}) ${maxAt[2]}`);
    out.push(`  → 盒底 2.1538 / 爪顶 2.2737 / 盖顶 2.2900 与它的余量：${((2.1538 - maxTop) * 1000).toFixed(1)} mm`);

    // 皮带落点：盒足迹 110×110
    out.push('');
    out.push('=== 皮带落点足迹（110×110，10 mm 格）里「顶面 > 2.10」的实体 ===');
    const f2 = new Map();
    let mt2 = -9, m2at = null;
    for (let x = 0.906; x <= 1.0161; x += 0.01) {
      for (let z = 0.705; z <= 0.8151; z += 0.01) {
        const h = topAt(+x.toFixed(3), +z.toFixed(3));
        if (!h) continue;
        if (h.y > mt2) { mt2 = h.y; m2at = [x, z, h.n]; }
        if (h.y > 2.10) {
          const k = h.n + ' @' + h.y.toFixed(3);
          if (!f2.has(k)) f2.set(k, 0);
          f2.set(k, f2.get(k) + 1);
        }
      }
    }
    if (!f2.size) out.push('  （无）');
    for (const [k, n] of f2) out.push(`  ${k}  采样 ${n}`);
    out.push(`  最高实体 ${f(mt2)} @ (${m2at[0]}, ${m2at[1]}) ${m2at[2]}`);
    out.push(`  → 盒顶 2.1257 与它的余量 ${((mt2 - 2.1257) * 1000).toFixed(1)} mm`);

    // 爪外廓在落点四周（±102.5）范围内 2.04~2.13 高度是否有东西
    out.push('');
    out.push('=== 落点四周 ±105 mm（爪外廓）内 y 2.04~2.13 高度水平射线 ===');
    const dirs = [['+X', 1, 0], ['-X', -1, 0], ['+Z', 0, 1], ['-Z', 0, -1]];
    const rect = { x0: 0.961 - 0.1025, x1: 0.961 + 0.1025, z0: 0.760 - 0.1025, z1: 0.760 + 0.1025 };
    [2.045, 2.075, 2.105, 2.125].forEach(y => {
      const row = [];
      dirs.forEach(([t, ax, az]) => {
        const o = ax === 1 ? new T.Vector3(rect.x1, y, 0.760) : ax === -1 ? new T.Vector3(rect.x0, y, 0.760)
          : az === 1 ? new T.Vector3(0.961, y, rect.z1) : new T.Vector3(0.961, y, rect.z0);
        const d = new T.Vector3(ax, 0, az);
        rc.set(o, d); rc.far = 0.5;
        const h = rc.intersectObjects(tg, false).filter(q => q.distance > 0.0008)[0];
        row.push(`${t} ${h ? (h.distance * 1000).toFixed(1) + 'mm' : '>500'}`);
      });
      out.push(`  y=${y}  ${row.join('  ')}`);
    });
    return out.join('\n');
  });
  console.log(L);
  await b.close(); server.close();
})();
