const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9289, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9289/index.html?v=1', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const res = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction, L = [];
    const YAX = new THREE.Vector3(0, 1, 0), XAX = new THREE.Vector3(1, 0, 0), ZAX = new THREE.Vector3(0, 0, 1);
    const setP = p => {
      fa.rigs.J1.quaternion.setFromAxisAngle(YAX, p[0]);
      fa.rigs.J2.quaternion.setFromAxisAngle(XAX, p[1]);
      fa.rigs.J3.quaternion.setFromAxisAngle(XAX, p[2]);
      fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
      fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - p[1] - p[2]);
      fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, p[0]);
      v.root.updateMatrixWorld(true);
    };
    const face = p => { setP(p); return new THREE.Vector3(0, 0, 0.1063).applyMatrix4(fa.rigs.J6.matrixWorld); };

    // 网格扫描：在 (0.961, 0.760) 竖直方向上，找能达到的最低吸附面
    const TX = 0.961, TZ = 0.760;
    let best = null;
    for (let j1 = 0.80; j1 <= 1.00; j1 += 0.01) {
      for (let j2 = 0.60; j2 <= 1.35; j2 += 0.01) {
        for (let j3 = -0.65; j3 <= 0.35; j3 += 0.01) {
          const p = face([j1, j2, j3]);
          const r = Math.hypot(p.x - TX, p.z - TZ);
          if (r > 0.012) continue;
          if (!best || p.y < best.y) best = { y: p.y, j1, j2, j3, r };
        }
      }
    }
    L.push('传送带 (0.961,0.760) 竖直方向最低吸附面: ' + (best ? best.y.toFixed(4) + '  at j1=' + best.j1.toFixed(2) + ' j2=' + best.j2.toFixed(2) + ' j3=' + best.j3.toFixed(2) + ' r=' + (best.r * 1000).toFixed(1) + 'mm' : 'none'));

    // 同样对芯片台/盖子台/固定台/吸盘位做一次最低点确认
    for (const [nm, x, z] of [['chip', -0.0782, -2.0226], ['seatB', 0.414, -0.122], ['seatC', 0.533, -0.122], ['lid', 0.4165, 0.1233], ['vac', -0.443, 0.871]]) {
      let lo = null;
      for (let j1 = -0.3; j1 <= 3.3; j1 += 0.05) {
        for (let j2 = -0.6; j2 <= 1.4; j2 += 0.02) {
          for (let j3 = -0.8; j3 <= 0.9; j3 += 0.02) {
            const p = face([j1, j2, j3]);
            if (Math.hypot(p.x - x, p.z - z) > 0.02) continue;
            if (!lo || p.y < lo.y) lo = { y: p.y, j1, j2, j3 };
          }
        }
      }
      L.push(nm + ' 竖直最低吸附面 ' + (lo ? lo.y.toFixed(4) + ' j1=' + lo.j1.toFixed(2) + ' j2=' + lo.j2.toFixed(2) + ' j3=' + lo.j3.toFixed(2) : 'none'));
    }
    return L.join('\n');
  });
  console.log(res);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
