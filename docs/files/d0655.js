// 量 J6 法兰在 J6 局部坐标里的位置（判断吸盘安装面）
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
  await new Promise(r => server.listen(9297, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror]', e.message));
  await pg.goto('http://127.0.0.1:9297/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const j6 = tw.root.getObjectByName('RIG_J6');
    const res = { j6World: null, flange: [], nearJ6: [] };
    if (j6) { const p = new THREE.Vector3(); j6.getWorldPosition(p); res.j6World = p.toArray().map(x => +x.toFixed(4)); }
    // J6 局部坐标 = 相对 j6 的逆矩阵
    const inv = new THREE.Matrix4();
    if (j6) { j6.updateWorldMatrix(true, false); inv.copy(j6.matrixWorld).invert(); }
    const scan = [];
    tw.scene.traverse(o => {
      if (!o.isMesh) return;
      const nm = o.name || '';
      const bbW = new THREE.Box3().setFromObject(o);
      const inJ6 = bbW.clone().applyMatrix4(inv);
      scan.push({
        n: nm, mat: o.material && o.material.name,
        world: [bbW.min.toArray().map(v => +v.toFixed(3)), bbW.max.toArray().map(v => +v.toFixed(3))],
        j6: [inJ6.min.toArray().map(v => +v.toFixed(3)), inJ6.max.toArray().map(v => +v.toFixed(3))],
      });
    });
    res.flange = scan.filter(s => /FLANGE|法兰/i.test(s.n) || /FLANGE|法兰/i.test(s.mat || ''));
    // J6 原点附近（世界距离 < 0.35）的件
    const P = new THREE.Vector3(...(res.j6World || [0, 0, 0]));
    res.nearJ6 = scan.filter(s => {
      const c = new THREE.Vector3((s.world[0][0] + s.world[1][0]) / 2, (s.world[0][1] + s.world[1][1]) / 2, (s.world[0][2] + s.world[1][2]) / 2);
      return c.distanceTo(P) < 0.30;
    }).slice(0, 14).map(s => ({ n: s.n, mat: s.mat, j6: s.j6, world: s.world }));
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})();
