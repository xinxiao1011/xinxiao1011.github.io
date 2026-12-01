// 找加热台附近的小件节点（凸台/螺钉），并对底段顶点做世界坐标平面直方图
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
  const PORT = 9287;
  await new Promise(r => server.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html?v=` + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, L = [];
    v.scene.updateMatrixWorld(true);
    let heater = null;
    v.scene.traverse(o => { if (o.isMesh && o.name === '工作台_工装72') heater = o; });
    const hb = new T.Box3().setFromObject(heater);
    L.push('加热台 bbox ' + ['x', 'y', 'z'].map(k => `${k}[${hb.min[k].toFixed(4)},${hb.max[k].toFixed(4)}]`).join(' '));

    // ---- (a) 附近小件 ----
    L.push('');
    L.push('--- 加热台 bbox 外扩 40mm 内的小网格（尺寸<60mm）---');
    const near = [];
    v.scene.traverse(o => {
      if (!o.isMesh || o === heater) return;
      const bb = new T.Box3().setFromObject(o);
      if (bb.isEmpty()) return;
      const s = bb.getSize(new T.Vector3());
      if (s.x > 0.06 && s.y > 0.06 && s.z > 0.06) return;
      const c = bb.getCenter(new T.Vector3());
      if (c.x < hb.min.x - 0.04 || c.x > hb.max.x + 0.04) return;
      if (c.y < hb.min.y - 0.04 || c.y > hb.max.y + 0.04) return;
      if (c.z < hb.min.z - 0.04 || c.z > hb.max.z + 0.04) return;
      near.push(`${(o.name || '(无名)').padEnd(22)} 尺寸 ${(s.x * 1000).toFixed(1)}×${(s.y * 1000).toFixed(1)}×${(s.z * 1000).toFixed(1)} mm  中心 (${c.x.toFixed(4)}, ${c.y.toFixed(4)}, ${c.z.toFixed(4)})`);
    });
    L.push(near.length ? near.join('\n') : '（无）');

    // ---- (b) 顶点平面直方图 ----
    const g = heater.geometry, pos = g.attributes.position;
    const m = new T.Matrix4(); heater.updateMatrixWorld(true);
    m.copy(heater.matrixWorld);
    const V = [];
    const step = Math.max(1, Math.floor(pos.count / 200000));
    for (let i = 0; i < pos.count; i += step) {
      const p = new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m);
      V.push(p);
    }
    L.push('');
    L.push(`顶点采样 ${V.length} / ${pos.count}`);

    const hist = (arr, key, lo, hi, bin) => {
      const map = new Map();
      for (const p of arr) {
        const v = p[key];
        if (v < lo || v > hi) continue;
        const k = Math.round(v / bin) * bin;
        map.set(k, (map.get(k) || 0) + 1);
      }
      return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    };

    // 底段：y 1.655 ~ 1.735（圆点所在高度带）
    const lowBand = V.filter(p => p.y > 1.6520 && p.y < 1.7400);
    L.push('');
    L.push(`底段顶点 ${lowBand.length} 个，X 直方图（bin 0.5mm）：`);
    L.push('  ' + hist(lowBand, 'x', hb.min.x, hb.max.x, 0.0005).map(([k, n]) => `${(k * 1000).toFixed(1)}:${n}`).join('  '));
    L.push('  底段 Z 直方图：');
    L.push('  ' + hist(lowBand, 'z', hb.min.z, hb.max.z, 0.0005).map(([k, n]) => `${(k * 1000).toFixed(1)}:${n}`).join('  '));

    // 中段：y 1.75~1.85（无圆点，作对照）
    const midBand = V.filter(p => p.y > 1.7500 && p.y < 1.8500);
    L.push('');
    L.push(`中段顶点 ${midBand.length} 个，X 直方图：`);
    L.push('  ' + hist(midBand, 'x', hb.min.x, hb.max.x, 0.0005).map(([k, n]) => `${(k * 1000).toFixed(1)}:${n}`).join('  '));
    L.push('  中段 Z 直方图：');
    L.push('  ' + hist(midBand, 'z', hb.min.z, hb.max.z, 0.0005).map(([k, n]) => `${(k * 1000).toFixed(1)}:${n}`).join('  '));
    return L;
  });
  console.log(out.join('\n'));
  await b.close(); server.close();
})();
