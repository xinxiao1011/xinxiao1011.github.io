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
  await new Promise(r => server.listen(9280, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9280/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    const m = v.root.getObjectByName('工作台_工装45');
    const g = m.geometry.boundingBox;
    const inv = m.matrixWorld.clone().invert();
    const fix = (v.labels || []).find(o => o.spec.text === '固定台');
    const fd = fix.dot.getBoundingClientRect();
    const fdot = [fd.left + fd.width / 2, fd.top + fd.height / 2];
    L.push('固定台 圆点屏幕 (' + fdot.map(n => Math.round(n)).join(',') + ')');
    const rc = new THREE.Raycaster();
    const W = v.stage.clientWidth, H = v.stage.clientHeight;
    const cands = [
      ['近左1', 0.300, 0.400],
      ['近左2', 0.300, 0.420],
      ['近左3', 0.350, 0.420],
      ['近左4', 0.280, 0.380],
      ['中左 ', 0.300, 0.120],
    ];
    for (const [nm, wx, wz] of cands) {
      rc.set(new THREE.Vector3(wx, 2.30, wz), new THREE.Vector3(0, -1, 0));
      const h = rc.intersectObject(m, true).filter(o => o.object.isMesh)[0];
      if (!h) { L.push(nm + ' 无命中'); continue; }
      const world = h.point.clone();
      const local = world.clone().applyMatrix4(inv);
      const at = [
        (local.x - g.min.x) / (g.max.x - g.min.x),
        (local.y - g.min.y) / (g.max.y - g.min.y),
        (local.z - g.min.z) / (g.max.z - g.min.z),
      ];
      const sp = world.clone().project(v.camera);
      const sx = (sp.x * 0.5 + 0.5) * W, sy = (-sp.y * 0.5 + 0.5) * H;
      L.push(nm + ' 世界=(' + world.x.toFixed(3) + ',' + world.y.toFixed(3) + ',' + world.z.toFixed(3) + ')  at=[' + at.map(n => n.toFixed(4)).join(', ') +
        ']  屏幕(' + Math.round(sx) + ',' + Math.round(sy) + ')  距固定台圆点=' + Math.round(Math.hypot(sx - fdot[0], sy - fdot[1])) + 'px');
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
