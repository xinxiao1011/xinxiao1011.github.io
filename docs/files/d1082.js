// 推料槽横截面精确扫描 + 气缸安装空间
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9268, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9268/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const r = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, f = n => +n.toFixed(4);
    const meshes = [];
    v.root.traverse(o => { if (o.isMesh && o.geometry) meshes.push(o); });
    v.batches.forEach(m => meshes.push(m));
    const rc = new T.Raycaster();
    const skip = new Set([v.root.getObjectByName('工作台_工装10')]);
    const down = (x, z, from = 2.30, far = 0.8) => {
      rc.set(new T.Vector3(x, from, z), new T.Vector3(0, -1, 0)); rc.far = far;
      const h = rc.intersectObjects(meshes, false).filter(o => !skip.has(o.object))[0];
      return h ? f(from - h.distance) : null;
    };
    const side = (x, y, z) => {
      rc.set(new T.Vector3(x, y, z), new T.Vector3(0, 0, 1)); rc.far = 1.2;
      const h = rc.intersectObjects(meshes, false).filter(o => !skip.has(o.object))[0];
      return h ? { at: f(h.distance), p: f(z + h.distance) } : null;
    };
    const out = { profile: {}, ahead: {} };
    // x 剖面：每个 z 上，从 2.30 往下打，记录顶面高度
    for (const z of [-0.38, -0.34, -0.30, -0.26, -0.22, -0.18, -0.14, -0.10, -0.06]) {
      const row = [];
      for (let x = 0.78; x <= 1.02; x += 0.01) row.push(down(+x.toFixed(3), z));
      out.profile['z=' + z] = row;
    }
    // 前方通道：件前缘开始向 +z 扫描，看各 x 高度上有没有挡
    for (const y of [2.035, 2.056, 2.075]) {
      for (const x of [0.87, 0.907, 0.945]) {
        out.ahead['y' + y + ' x' + x] = side(x, y, -0.115);
      }
    }
    return out;
  });

  const xs = []; for (let x = 0.78; x <= 1.02; x += 0.01) xs.push(+x.toFixed(2));
  console.log('x 采样: ' + xs.join(' '));
  for (const k in r.profile) {
    console.log(k + '  ' + r.profile[k].map(v => v === null ? ' .  ' : String(v.toFixed(3)).padStart(5)).join(''));
  }
  console.log('\n前方通道（从 z=−0.115 朝 +z）：');
  for (const k in r.ahead) console.log(' ' + k + ' → ' + JSON.stringify(r.ahead[k]));
  console.log('\npageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
