// 定位台面01 上 z 0.5~0.65 的那处 1.841 遮挡物，并扫出它的实际范围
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
  await new Promise(r => server.listen(9273, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9273/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, out = [];
    const f = (n) => +n.toFixed(5);
    const rc = new T.Raycaster();
    v.scene.updateMatrixWorld(true);
    const targets = [];
    v.scene.traverse(o => { if (o.isMesh && o.visible !== false) targets.push(o); });

    // 从 (−0.5,1.70,0.55) 上打，看命中哪个 mesh
    rc.set(new T.Vector3(-0.5, 1.70, 0.55), new T.Vector3(0, 1, 0)); rc.far = 1.0;
    const h = rc.intersectObjects(targets, false)[0];
    if (h) {
      const o = h.object;
      const bx = new T.Box3().setFromObject(o);
      out.push(`命中 ${o.name || o.type}  面高 ${f(1.70 + h.distance)}`);
      out.push(`  该 mesh bbox x ${f(bx.min.x)}~${f(bx.max.x)} y ${f(bx.min.y)}~${f(bx.max.y)} z ${f(bx.min.z)}~${f(bx.max.z)}`);
      out.push(`  三角形数 ${o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3}`);
    }

    // 沿 x=-0.528 扫 z，找 1.841 遮挡的 z 上界与 2.08 遮挡的 z 下界
    const up = new T.Vector3(0, 1, 0);
    out.push('');
    out.push('z 扫描（x=-0.52794，从 1.70 上打）');
    for (let z = 0.50; z <= 0.72001; z += 0.01) {
      rc.set(new T.Vector3(-0.52794, 1.70, z), up); rc.far = 1.0;
      const hit = rc.intersectObjects(targets, false)[0];
      out.push(`  z=${z.toFixed(3)} → ${hit ? f(1.70 + hit.distance) + '  ' + (hit.object.name || 'mesh') : '通透'}`);
    }
    // 顺带看 z 0.58~0.66 时件(±44.14)的四角是否还落在台面01 上
    out.push('');
    for (const z of [0.58, 0.60, 0.62, 0.66]) {
      rc.set(new T.Vector3(-0.52794, 2.30, z), new T.Vector3(0, -1, 0)); rc.far = 0.9;
      const hit = rc.intersectObjects(targets, false)[0];
      out.push(`  下射线 z=${z} → ${hit ? f(2.30 - hit.distance) + '  ' + (hit.object.name || 'mesh') : '无'}`);
    }
    return out;
  });
  console.log(L.join('\n'));
  await b.close(); server.close();
})();
