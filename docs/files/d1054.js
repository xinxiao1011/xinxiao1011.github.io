// 台面01 上方「竖直通道」普查：每个 (x,z) 从 1.70 往上打射线，看第一处遮挡高度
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
  await new Promise(r => server.listen(9272, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9272/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, out = [];
    const rc = new T.Raycaster();
    v.scene.updateMatrixWorld(true);
    const targets = [];
    v.scene.traverse(o => { if (o.isMesh && o.visible !== false) targets.push(o); });
    const up = new T.Vector3(0, 1, 0);

    const col = (x, z) => {
      rc.set(new T.Vector3(x, 1.70, z), up);
      rc.far = 1.2;
      const hits = rc.intersectObjects(targets, false).filter(h => h.distance > 0.001);
      if (!hits.length) return { y: 9, name: '-' };
      const h = hits[0];
      return { y: 1.70 + h.distance, name: h.object.name || h.object.type };
    };

    out.push('列普查（值=第一处遮挡高度）');
    const xs = [-0.60, -0.55, -0.50, -0.45, -0.40, -0.35, -0.30, -0.25, -0.20];
    const zs = [0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.80, 0.85];
    out.push('        z=' + zs.map(z => z.toFixed(2).padStart(7)).join(''));
    for (const x of xs) {
      let line = 'x=' + x.toFixed(2) + ' ';
      for (const z of zs) {
        const c = col(x, z);
        line += (c.y > 8 ? '  ---  ' : c.y.toFixed(2).padStart(7));
      }
      out.push(line);
    }
    out.push('');
    out.push('明细（只列遮挡 < 2.45 的）：');
    for (const x of xs) for (const z of zs) {
      const c = col(x, z);
      if (c.y < 2.45) out.push(`  (${x.toFixed(2)}, ${z.toFixed(2)}) → ${c.y.toFixed(3)}  ${c.name}`);
    }
    // 台面01 顶面复核
    for (const [x, z] of [[-0.52794, 0.75], [-0.52794, 0.60], [-0.52794, 0.90]]) {
      rc.set(new T.Vector3(x, 2.4, z), new T.Vector3(0, -1, 0));
      rc.far = 1.0;
      const h = rc.intersectObjects(targets, false).filter(q => q.distance > 0.001)[0];
      out.push(`  下射线 (${x}, ${z}) → ${h ? (2.4 - h.distance).toFixed(5) + '  ' + (h.object.name || '') : '无'}`);
    }
    return out;
  });
  console.log(L.join('\n'));
  await b.close(); server.close();
})();
