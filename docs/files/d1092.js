// 对加热台四个立面做毫米级射线扫描：找「三个小圆点」和「两根小圆柱」在哪个面上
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
  const PORT = 9285;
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
    // 只打加热台本体这一块
    let heater = null;
    v.scene.traverse(o => { if (o.isMesh && o.name === '工作台_工装72') heater = o; });
    if (!heater) return ['找不到 工作台_工装72'];
    const bb = new T.Box3().setFromObject(heater);
    L.push(`加热台 bbox  x[${bb.min.x.toFixed(4)},${bb.max.x.toFixed(4)}]  y[${bb.min.y.toFixed(4)},${bb.max.y.toFixed(4)}]  z[${bb.min.z.toFixed(4)},${bb.max.z.toFixed(4)}]`);

    const rc = new T.Raycaster();
    const tg = [heater];

    // 四个立面：法向朝外的方向 + 平面坐标轴
    const FACES = [
      { name: '+Z', n: new T.Vector3(0, 0, 1), plane: bb.max.z },
      { name: '-Z', n: new T.Vector3(0, 0, -1), plane: bb.min.z },
      { name: '+X', n: new T.Vector3(1, 0, 0), plane: bb.max.x },
      { name: '-X', n: new T.Vector3(-1, 0, 0), plane: bb.min.x },
    ];
    // 面上两个切向轴
    const tanOf = f => f.name.includes('Z') ? [new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0)]
                                            : [new T.Vector3(0, 0, 1), new T.Vector3(0, 1, 0)];

    const yLo = bb.min.y + 0.004, yHi = bb.min.y + 0.085;   // 只扫下沿一段（圆点在那里）
    for (const f of FACES) {
      const [t1, t2] = tanOf(f);
      const c = bb.getCenter(new T.Vector3());
      const devs = [];
      const cols = [], rows = [];
      for (let i = 0; i <= 56; i++) {
        const u = -0.125 + i * 0.25 / 56;                 // 切向1，覆盖 ±125 mm
        for (let j = 0; j <= 20; j++) {
          const w = yLo + (yHi - yLo) * j / 20;           // 高度（世界 y）
          // 起点：沿法向离面 60 mm
          const p = new T.Vector3().copy(c);
          // 用切向分量置位
          if (f.name.includes('Z')) { p.set(c.x + u, 0, f.plane); }
          else { p.set(f.plane, 0, c.z + u); }
          p.y = w;
          p.addScaledVector(f.n, 0.06);
          rc.set(p, f.n.clone().negate()); rc.far = 0.12;
          const hit = rc.intersectObjects(tg, false)[0];
          if (!hit) continue;
          // 命中点相对「面平面」的偏移：正 = 凸出，负 = 凹进
          const hp = hit.point;
          const off = f.name.includes('Z') ? (hp.z - f.plane) * (f.name === '+Z' ? 1 : -1)
                                          : (hp.x - f.plane) * (f.name === '+X' ? 1 : -1);
          devs.push({ u, w, off });
        }
      }
      const pro = devs.filter(d => d.off > 0.0004 && d.off < 0.02);
      const rec = devs.filter(d => d.off < -0.0004 && d.off > -0.02);
      const maxPro = pro.length ? Math.max(...pro.map(d => d.off)) : 0;
      const maxRec = rec.length ? Math.min(...rec.map(d => d.off)) : 0;
      L.push(`${f.name} 面：命中 ${devs.length} 点，凸起点 ${pro.length}（最大 ${(maxPro * 1000).toFixed(2)} mm），凹陷点 ${rec.length}（最大 ${(maxRec * 1000).toFixed(2)} mm）`);
      // 凸起/凹陷点的位置分布（u, y）
      const show = (arr, tag) => {
        if (!arr.length) return;
        const us = arr.map(d => d.u), ys = arr.map(d => d.w);
        L.push(`   ${tag}  u ${(Math.min(...us) * 1000).toFixed(0)}~${(Math.max(...us) * 1000).toFixed(0)} mm，y ${(Math.min(...ys) * 1000).toFixed(0)}~${(Math.max(...ys) * 1000).toFixed(0)} mm`);
      };
      show(pro, '凸起'); show(rec, '凹陷');
    }
    return L;
  });
  console.log(out.join('\n'));
  await b.close(); server.close();
})();
