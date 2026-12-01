// 加热台四个立面的深度字符图：把每个面打成 ASCII 深度图，直接看孔/凸台/凹槽在哪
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
  const PORT = 9286;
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
    const bb = new T.Box3().setFromObject(heater);
    const c = bb.getCenter(new T.Vector3());
    L.push(`bbox x[${bb.min.x.toFixed(4)},${bb.max.x.toFixed(4)}] y[${bb.min.y.toFixed(4)},${bb.max.y.toFixed(4)}] z[${bb.min.z.toFixed(4)},${bb.max.z.toFixed(4)}]`);
    const rc = new T.Raycaster(); const tg = [heater];
    const FACES = [
      { name: '+Z', n: new T.Vector3(0, 0, 1), plane: bb.max.z, ax: 'x' },
      { name: '-Z', n: new T.Vector3(0, 0, -1), plane: bb.min.z, ax: 'x' },
      { name: '+X', n: new T.Vector3(1, 0, 0), plane: bb.max.x, ax: 'z' },
      { name: '-X', n: new T.Vector3(-1, 0, 0), plane: bb.min.x, ax: 'z' },
    ];
    const NY = 30, NU = 60;
    for (const f of FACES) {
      L.push('');
      L.push(`===== ${f.name} 面  （法向 ${f.n.toArray().join(',')}，平面 ${f.plane.toFixed(4)}）=====`);
      const rows = [];
      for (let j = NY; j >= 0; j--) {
        const y = bb.min.y + (bb.max.y - bb.min.y) * (0.02 + 0.96 * j / NY);
        let line = `y${(y * 1000).toFixed(0).padStart(5)} `;
        for (let i = 0; i <= NU; i++) {
          const u = bb.min[0] === undefined ? 0 : 0;   // placeholder
          const uu = -0.14 + 0.28 * i / NU;            // 相对中心 ±140 mm
          const p = new T.Vector3();
          if (f.ax === 'x') p.set(c.x + uu, y, f.plane);
          else p.set(f.plane, y, c.z + uu);
          p.addScaledVector(f.n, 0.08);
          rc.set(p, f.n.clone().negate()); rc.far = 0.16;
          const hit = rc.intersectObjects(tg, false)[0];
          if (!hit) { line += ' '; continue; }
          const hp = hit.point;
          const off = f.ax === 'x' ? (hp.x - f.plane) * Math.sign(f.n.x || 1)
                                   : (hp.z - f.plane) * Math.sign(f.n.z || 1);
          const mm = off * 1000;
          line += mm > 0.6 ? '#' : mm > -0.6 ? '=' : mm > -1.6 ? '-' : mm > -3.5 ? ':' : '.';
        }
        rows.push(line);
      }
      L.push('        ' + '-'.repeat(NU + 1) + '  ← 切向 ' + (f.ax === 'x' ? 'x' : 'z') + ' −140~+140 mm');
      L.push(...rows);
    }
    L.push('');
    L.push('图例  # 凸出>0.6mm   = 平面(±0.6)   - 凹0.6~1.6   : 凹1.6~3.5   . 凹>3.5   空格=无命中');
    return L;
  });
  console.log(out.join('\n'));
  await b.close(); server.close();
})();
