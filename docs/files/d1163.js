// 用 returnLid() 复原「盒盖原来的落位」，量出吸附面目标高度与干涉余量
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
  await new Promise(r => server.listen(9295, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:9295/index.html?v=` + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1000);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = (x, n = 4) => (+x).toFixed(n);
    const BB = (o) => { o.updateMatrixWorld(true); return new T.Box3().setFromObject(o); };
    const fmt = (tag, bb) => `${tag}: x[${f(bb.min.x)},${f(bb.max.x)}] y[${f(bb.min.y)},${f(bb.max.y)}] z[${f(bb.min.z)},${f(bb.max.z)}]  ${((bb.max.x - bb.min.x) * 1000).toFixed(1)}×${((bb.max.y - bb.min.y) * 1000).toFixed(1)}×${((bb.max.z - bb.min.z) * 1000).toFixed(1)}`;

    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 90000) fa.update(0.02);
    fa.active = false;
    v.scene.updateMatrixWorld(true);
    L.push('== 流程六结束 ==');
    const boxBB = BB(fa.box);
    L.push(fmt('盒', boxBB));
    L.push(fmt('盒盖（在盖子台）', BB(fa.lid)));
    L.push(fmt('散热器', BB(fa.heat)));

    // 关键：直接把盖子按「模型自带归位关系」放回盒子
    L.push('');
    L.push('== 调 returnLid() 归位 ==');
    fa.returnLid();
    v.scene.updateMatrixWorld(true);
    const lidBB = BB(fa.boxLid);
    L.push(fmt('盒盖（归位后）', lidBB));
    L.push(`  → 盖顶 ${f(lidBB.max.y)}  盖底 ${f(lidBB.min.y)}  中心 x ${f((lidBB.min.x + lidBB.max.x) / 2)} z ${f((lidBB.min.z + lidBB.max.z) / 2)}`);
    L.push(`  → 与盒体水平关系：盒 x[${f(boxBB.min.x)},${f(boxBB.max.x)}] z[${f(boxBB.min.z)},${f(boxBB.max.z)}]`);
    L.push(`  → 盖底 − 盒口沿(2.12691) = ${((lidBB.min.y - 2.12691) * 1000).toFixed(2)} mm`);
    L.push(`  → 盖底 − 散热器顶(${f(BB(fa.heat).max.y)}) = ${((lidBB.min.y - BB(fa.heat).max.y) * 1000).toFixed(2)} mm`);
    L.push(`  → 盖 x 范围相对盒：左 ${((lidBB.min.x - boxBB.min.x) * 1000).toFixed(2)} mm / 右 ${((boxBB.max.x - lidBB.max.x) * 1000).toFixed(2)} mm`);
    L.push(`  → 盖 z 范围相对盒：前 ${((lidBB.min.z - boxBB.min.z) * 1000).toFixed(2)} mm / 后 ${((boxBB.max.z - lidBB.max.z) * 1000).toFixed(2)} mm`);

    // 上射线：确认这个位置上方到 2.70 通透
    const rc = new T.Raycaster();
    const tg = []; v.scene.traverse(o => { if (o.isMesh && o.visible !== false) tg.push(o); });
    L.push('');
    L.push('== 盒上方净空（上射线）==');
    for (const [x, z] of [[0.4165, 0.1233], [0.37, 0.08], [0.46, 0.17], [0.414, -0.122]]) {
      rc.set(new T.Vector3(x, lidBB.max.y + 0.01, z), new T.Vector3(0, 1, 0)); rc.far = 0.7;
      const h = rc.intersectObjects(tg, false).filter(q => q.distance > 0.0005)[0];
      L.push(`  (${f(x, 3)}, ${f(z, 3)}) 从 ${f(lidBB.max.y + 0.01)} 上 → ${h ? f(lidBB.max.y + 0.01 + h.distance) + ' (' + h.object.name + ')' : '--- 到 2.7 通透'}`);
    }
    // 空载时（盖还没盖上）盒口上方
    L.push('');
    L.push('== 盒口中心下射线（含散热器）==');
    for (const [x, z] of [[0.4165, 0.1233], [0.38, 0.09], [0.45, 0.16]]) {
      rc.set(new T.Vector3(x, 2.60, z), new T.Vector3(0, -1, 0)); rc.far = 1.0;
      const h = rc.intersectObjects(tg, false).filter(q => q.distance > 0.0005)[0];
      L.push(`  (${f(x, 3)}, ${f(z, 3)}) → ${h ? f(2.60 - h.distance) + ' (' + h.object.name + ')' : '无'}`);
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
