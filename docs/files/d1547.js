// 查清「传送带落点上方 2.078 处的遮挡物」是什么 + 皮带真实范围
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
  await new Promise(r => server.listen(9295, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9295/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, out = [];
    const f = (n, d = 4) => +(+n).toFixed(d);
    const mm = n => +(n * 1000).toFixed(1);
    const chain = o => { const a = []; let p = o; while (p && a.length < 5) { a.push((p.name || '(无名)') + (p.type === 'Mesh' ? '[Mesh]' : '')); p = p.parent; } return a.join(' < '); };

    v.scene.updateMatrixWorld(true);
    const rc = new T.Raycaster();
    const tg = []; v.scene.traverse(o => { if (o.isMesh && o.visible !== false) tg.push(o); });
    const down = new T.Vector3(0, -1, 0);

    out.push('=== (0.961, 0.760) 向下全部命中 ===');
    rc.set(new T.Vector3(0.961, 2.60, 0.760), down); rc.far = 1.2;
    const hits = rc.intersectObjects(tg, false).filter(q => q.distance > 0.0005);
    hits.slice(0, 8).forEach((h, i) => {
      const bb = new T.Box3().setFromObject(h.object);
      out.push(`  ${i}: y=${f(2.60 - h.distance)}  ${chain(h.object)}`);
      out.push(`      bbox x[${f(bb.min.x)},${f(bb.max.x)}] y[${f(bb.min.y)},${f(bb.max.y)}] z[${f(bb.min.z)},${f(bb.max.z)}]`);
    });

    out.push('');
    out.push('=== 该遮挡物的水平范围（在 y=2.0785 高度，从 2.60 下打，看命中 2.075~2.082 的格子）===');
    let xmin = 9, xmax = -9, zmin = 9, zmax = -9;
    for (let x = 0.60; x <= 1.30; x += 0.02) {
      for (let z = 0.30; z <= 1.20; z += 0.02) {
        rc.set(new T.Vector3(x, 2.60, z), down); rc.far = 1.0;
        const h = rc.intersectObjects(tg, false).filter(q => q.distance > 0.0005)[0];
        if (!h) continue;
        const y = 2.60 - h.distance;
        if (y > 2.0700 && y < 2.0900) { xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); }
      }
    }
    out.push(xmin > 8 ? '  未找到该高度的面' : `  覆盖 x[${f(xmin)},${f(xmax)}] z[${f(zmin)},${f(zmax)}]`);

    out.push('');
    out.push('=== 皮带面高程图（y 从 2.60 下打，每 40mm 一格，值 = 表面高度）===');
    const xs = [], zs = [];
    for (let x = 0.65; x <= 1.29; x += 0.08) xs.push(+x.toFixed(3));
    for (let z = 0.40; z <= 1.16; z += 0.08) zs.push(+z.toFixed(3));
    out.push('        ' + zs.map(z => String(z.toFixed(2)).padStart(6)).join(''));
    xs.forEach(x => {
      const row = [];
      zs.forEach(z => {
        rc.set(new T.Vector3(x, 2.60, z), down); rc.far = 1.2;
        const h = rc.intersectObjects(tg, false).filter(q => q.distance > 0.0005)[0];
        row.push((h ? (2.60 - h.distance).toFixed(3) : '  ---').padStart(6));
      });
      out.push(`x=${x.toFixed(2)}  ` + row.join(''));
    });

    out.push('');
    out.push('=== viewer.belt 状态 ===');
    const B = v.belt;
    out.push(`  keys=${Object.keys(B).join(',')}`);
    out.push(`  src=${B.src ? B.src.length : '-'} groups=${B.groups ? B.groups.length : '-'} zStart=${f(B.zStart)} zEnd=${f(B.zEnd)} paused=${B.paused} speed=${f(B.speed)}`);
    out.push(`  BELT 常量（viewer）：${v.BELT ? JSON.stringify(v.BELT) : '未暴露'}`);
    out.push(`  chipsRemoved=${B.chipsRemoved}`);
    return out.join('\n');
  });
  console.log(L);
  await b.close(); server.close();
})();
