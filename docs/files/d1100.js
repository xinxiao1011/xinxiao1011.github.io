// 流程七：台面01 区域网格下扫，找「装着散热器的盒子」的口沿与内腔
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
  await new Promise(r => server.listen(9299, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:9299/index.html?v=` + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1000);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, L = [];
    const f = (x, n = 3) => (+x).toFixed(n);
    v.scene.updateMatrixWorld(true);
    const rc = new T.Raycaster();
    const tg = []; v.scene.traverse(o => { if (o.isMesh && o.visible !== false) tg.push(o); });
    const down = new T.Vector3(0, -1, 0);
    const hitY = (x, z, y0 = 3.0) => {
      rc.set(new T.Vector3(x, y0, z), down); rc.far = 3.0;
      const h = rc.intersectObjects(tg, false).filter(q => q.distance > 0.0005)[0];
      return h ? y0 - h.distance : NaN;
    };

    // 只输出「低洼」区域（y 明显低于台面 1.6502 的地方，即凹槽/盒内）
    L.push('=== 台面01 区域高程图（数值 = 下射线命中高度 m；  . 表示 ≥1.62 的台面/凸起）===');
    L.push('     z\\x ' + Array.from({ length: 33 }, (_, i) => f(-0.90 + i * 0.025, 2).slice(-3).padStart(4)).join(''));
    for (let z = 0.05; z <= 0.75; z += 0.025) {
      let row = '';
      for (let x = -0.90; x <= -0.10; x += 0.025) {
        const y = hitY(x, z);
        row += isNaN(y) ? '   -' : (y < 1.60 ? f(y, 2).slice(-3).padStart(4) : '   .');
      }
      L.push(`  ${f(z, 3)} ${row}`);
    }

    // 精细：找最低点与凹槽范围
    L.push('');
    L.push('=== 低洼区统计（y < 1.62）===');
    let mn = 9, at = null, cnt = 0, mnx = 9, mxx = -9, mnz = 9, mxz = -9;
    for (let z = 0.05; z <= 0.80; z += 0.005)
      for (let x = -0.95; x <= -0.05; x += 0.005) {
        const y = hitY(x, z);
        if (isNaN(y) || y >= 1.62) continue;
        cnt++;
        if (y < mn) { mn = y; at = { x, z }; }
        mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mnz = Math.min(mnz, z); mxz = Math.max(mxz, z);
      }
    L.push(`  采样点 ${cnt}  最低 ${f(mn, 4)} @ (${f(at.x, 3)}, ${f(at.z, 3)})`);
    L.push(`  x 范围 ${f(mnx, 3)} ~ ${f(mxx, 3)}   z 范围 ${f(mnz, 3)} ~ ${f(mxz, 3)}`);
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
