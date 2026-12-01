// 流程七前置量测：流程六结束时的 盒 / 盒盖 / 吸盘 状态 + 两处上方净空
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
  await new Promise(r => server.listen(9293, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:9293/index.html?v=` + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1000);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = (x, n = 4) => (+x).toFixed(n);
    const fmtBB = (tag, o) => {
      const bb = new T.Box3().setFromObject(o);
      if (bb.isEmpty()) return `${tag}: 空`;
      return `${tag}: x[${f(bb.min.x)},${f(bb.max.x)}] y[${f(bb.min.y)},${f(bb.max.y)}] z[${f(bb.min.z)},${f(bb.max.z)}]  尺寸 ${((bb.max.x - bb.min.x) * 1000).toFixed(1)}×${((bb.max.y - bb.min.y) * 1000).toFixed(1)}×${((bb.max.z - bb.min.z) * 1000).toFixed(1)} mm`;
    };

    L.push('=== 初始状态 ===');
    v.scene.updateMatrixWorld(true);
    L.push(fmtBB('盒 FLOW_BOX', fa.box));
    L.push(`盒 position (${f(fa.box.position.x)}, ${f(fa.box.position.y)}, ${f(fa.box.position.z)})`);
    L.push(fmtBB('盒盖原体 boxLid', fa.boxLid));
    L.push(`盒盖 parent = ${fa.boxLid && fa.boxLid.parent ? fa.boxLid.parent.name : 'null'}`);
    const origLidBot = new T.Box3().setFromObject(fa.boxLid);
    L.push(`盒盖原始 顶 ${f(origLidBot.max.y)} 底 ${f(origLidBot.min.y)}  厚 ${((origLidBot.max.y - origLidBot.min.y) * 1000).toFixed(2)} mm`);
    L.push(fmtBB('吸盘 vac', fa.vac));
    L.push(`vac position = (${f(fa.vac.position.x)}, ${f(fa.vac.position.y)}, ${f(fa.vac.position.z)})   vacHome=(${f(fa.vacHome.x)}, ${f(fa.vacHome.y)}, ${f(fa.vacHome.z)})`);

    // 跑完六段
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 90000) fa.update(0.02);
    fa.active = false;
    v.scene.updateMatrixWorld(true);

    L.push('');
    L.push('=== 流程六结束时 ===');
    L.push(`stage=${fa.stage} seg=${fa.seg} elapsed=${f(fa.elapsed, 2)} cycles=${v.cycles || '-'}`);
    L.push(fmtBB('盒', fa.box));
    L.push(fmtBB('盒盖（载体 FLOW_LID）', fa.lid));
    L.push(`盒盖载体 position (${f(fa.lid.position.x)}, ${f(fa.lid.position.y)}, ${f(fa.lid.position.z)}) visible=${fa.lid.visible}`);
    L.push(fmtBB('散热器 heat', fa.heat));
    L.push(fmtBB('吸盘 vac', fa.vac));
    L.push(`vac position (${f(fa.vac.position.x)}, ${f(fa.vac.position.y)}, ${f(fa.vac.position.z)})  held=${fa.vacHeld} toolHeld=${fa.toolHeld}`);

    // 盒口内腔尺寸：在盒口高度切一刀，量四条内壁
    const rc = new T.Raycaster();
    const tg = []; v.scene.traverse(o => { if (o.isMesh && o.visible !== false) tg.push(o); });
    const down = new T.Vector3(0, -1, 0), up = new T.Vector3(0, 1, 0);
    const probe = (x, z, y0, tag) => {
      rc.set(new T.Vector3(x, y0, z), down); rc.far = 1.2;
      const h = rc.intersectObjects(tg, false).filter(q => q.distance > 0.0005)[0];
      L.push(`  ${tag} 下射线 (${f(x, 3)}, ${f(z, 3)}) 从 ${f(y0, 3)} → ${h ? f(y0 - h.distance) : '无'}  ${h && h.object ? '(' + h.object.name + ')' : ''}`);
    };
    L.push('');
    L.push('=== 盒口下射线 ===');
    probe(0.4165, 0.1233, 2.60, '盒心');
    probe(0.4165, 0.0750, 2.60, '盒内·前');
    probe(0.4165, 0.1720, 2.60, '盒内·后');

    // 上射线：盒口上方、盖子台上方
    const upProbe = (x, z, y0, tag) => {
      rc.set(new T.Vector3(x, y0, z), up); rc.far = 1.0;
      const h = rc.intersectObjects(tg, false).filter(q => q.distance > 0.0005)[0];
      L.push(`  ${tag} 上射线 (${f(x, 3)}, ${f(z, 3)}) 从 ${f(y0, 3)} → 第一遮挡 ${h ? f(y0 + h.distance) : '---'}  ${h && h.object ? '(' + h.object.name + ')' : ''}`);
    };
    L.push('');
    L.push('=== 上方净空 ===');
    upProbe(0.4165, 0.1233, 2.20, '盒心');
    upProbe(0.414, -0.122, 2.10, '盖子台中间格（盒盖位）');
    upProbe(-0.443, 0.871, 1.90, '吸盘位');

    // 盒盖在盖子台的落位
    L.push('');
    L.push(`LID_SEAT=(${f(fa.LID_SEAT ? fa.LID_SEAT.x : 0.414)}, 2.0100, -0.122)  LID_H 通过载体现值：顶 ${f(fa.lid.position.y)}`);
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
