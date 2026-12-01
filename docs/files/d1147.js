// 探针：对 工装11 / 工装16 区域做「高度图」——自上而下打射线，输出顶面高度 ASCII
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
  await new Promise(r => server.listen(9330, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9330/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  const out = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE;
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    // 只保留 工装11 / 工装16 的几何（克隆成可见网格），其余隐藏
    const pick = n => { let r = null; v.scene.traverse(o => { if (o.name === n) r = o; }); return r; };
    v.scene.traverse(o => { if (o.isMesh) o.visible = false; });
    const mk = (nm) => {
      const s = pick(nm), g = s.geometry.clone(); g.applyMatrix4(s.matrixWorld);
      const m = new TH.Mesh(g, new TH.MeshBasicMaterial({ side: TH.DoubleSide })); v.scene.add(m); return m;
    };
    const targets = [mk('工作台_工装11'), mk('工作台_工装16')];
    const rc = new TH.Raycaster();
    const down = new TH.Vector3(0, -1, 0);

    // 网格：x 1.26~1.54（步 8mm），z 2.03~2.30（步 8mm）
    const xs = [], zs = [];
    for (let x = 1.262; x <= 1.545; x += 0.008) xs.push(x);
    for (let z = 2.035; z <= 2.298; z += 0.008) zs.push(z);
    const rows = [];
    for (const x of xs) {
      let line = '';
      for (const z of zs) {
        rc.set(new TH.Vector3(x, 2.70, z), down);
        const h = rc.intersectObjects(targets, false);
        if (!h.length) { line += ' '; continue; }
        const y = (2.70 - h[0].distance) * 1000;   // mm
        // 用字符表示高度层级（2044..2545）
        const lv = Math.max(0, Math.min(35, Math.round((y - 2040) / 14.5)));
        line += '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'[lv];
      }
      rows.push(String(Math.round(x * 1000)).padStart(4) + ' ' + line);
    }
    return {
      zs: zs.map(z => Math.round(z * 1000)),
      rows,
    };
  });

  console.log('高度图：x 自上而下（每行 8mm），z 自左向右 ' + out.zs[0] + ' -> ' + out.zs[out.zs.length - 1] + ' mm');
  console.log('字符 0..Z 对应顶面高度 2040..2545 mm（每级 14.5mm）');
  console.log('     ' + out.zs.map((z, i) => (i % 5 === 0 ? String(z % 100).padStart(2, '0') : '  ')).join(''));
  out.rows.forEach(r => console.log(r));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
