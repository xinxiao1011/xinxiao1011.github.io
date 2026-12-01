// 流程七：找「固定台 + 装着散热器的盒子」+ 吸盘吸附端几何 + 盖子台上盖子的真实落位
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
  await new Promise(r => server.listen(9297, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:9297/index.html?v=` + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1000);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = (x, n = 4) => (+x).toFixed(n);
    v.scene.updateMatrixWorld(true);
    const fmtBB = (tag, o) => {
      const bb = new T.Box3().setFromObject(o);
      if (bb.isEmpty()) return `${tag}: 空`;
      return `${tag}: x[${f(bb.min.x)},${f(bb.max.x)}] y[${f(bb.min.y)},${f(bb.max.y)}] z[${f(bb.min.z)},${f(bb.max.z)}]  ${((bb.max.x - bb.min.x) * 1000).toFixed(1)}×${((bb.max.y - bb.min.y) * 1000).toFixed(1)}×${((bb.max.z - bb.min.z) * 1000).toFixed(1)}`;
    };

    // 1. 列出所有 mesh 名，找「固定台 / 盒 / 盖 / 散热器」
    const hits = [];
    v.scene.traverse(o => {
      if (!o.isMesh || o.visible === false) return;
      const n = o.name || '';
      if (/固定台|盒|盖|散热|芯片|吸盘/.test(n)) {
        const bb = new T.Box3().setFromObject(o);
        if (!bb.isEmpty()) hits.push({ n, bb, sz: [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z] });
      }
    });
    L.push('=== 名字含 固定台/盒/盖/散热/芯片/吸盘 的 mesh ===');
    hits.sort((a, c) => c.sz[0] * c.sz[1] - a.sz[0] * a.sz[1]).forEach(h => {
      L.push(`  ${h.n.padEnd(34)} x[${f(h.bb.min.x, 3)},${f(h.bb.max.x, 3)}] y[${f(h.bb.min.y, 3)},${f(h.bb.max.y, 3)}] z[${f(h.bb.min.z, 3)},${f(h.bb.max.z, 3)}]  ${(h.sz[0] * 1000).toFixed(0)}×${(h.sz[1] * 1000).toFixed(0)}×${(h.sz[2] * 1000).toFixed(0)}mm`);
    });

    // 2. fa 上的句柄
    L.push('');
    L.push('=== flowAction 句柄 ===');
    ['box', 'boxLid', 'lid', 'heat', 'heatSink', 'chip', 'vac', 'tool', 'seat', 'fixed'].forEach(k => {
      const o = fa[k];
      if (!o) { L.push(`  fa.${k} = ${o}`); return; }
      const bb = new T.Box3().setFromObject(o);
      L.push(`  fa.${k}: ${o.name || '(no name)'}  pos(${f(o.position.x, 3)},${f(o.position.y, 3)},${f(o.position.z, 3)}) vis=${o.visible} ` +
        (bb.isEmpty() ? '空' : `x[${f(bb.min.x, 3)},${f(bb.max.x, 3)}] y[${f(bb.min.y, 3)},${f(bb.max.y, 3)}] z[${f(bb.min.z, 3)},${f(bb.max.z, 3)}]`));
    });
    L.push(`  LID_SEAT = ${fa.LID_SEAT ? JSON.stringify(fa.LID_SEAT) : 'null'}`);
    L.push(`  vacHome = (${f(fa.vacHome.x, 3)},${f(fa.vacHome.y, 3)},${f(fa.vacHome.z, 3)})`);

    // 3. 吸盘吸附端：挂上后量 vacTip
    L.push('');
    fa.setVacMounted(true);
    const up = new T.Vector3(0, 1, 0);
    fa.rigs.J1.quaternion.setFromAxisAngle(up, 1.3265);
    fa.rigs.J2.quaternion.setFromAxisAngle(new T.Vector3(1, 0, 0), 0.6122);
    fa.rigs.J3.quaternion.setFromAxisAngle(new T.Vector3(1, 0, 0), 0.7073);
    fa.rigs.J5.quaternion.setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2 - 0.6122 - 0.7073);
    fa.rigs.J6.quaternion.setFromAxisAngle(new T.Vector3(0, 0, 1), 1.3265);
    v.root.updateMatrixWorld(true);
    const vp = fa.vacPoint();
    L.push(`  挂载后 vacPoint = (${f(vp.x)}, ${f(vp.y)}, ${f(vp.z)})`);
    L.push(`  挂载后 vac.position = (${f(fa.vac.position.x)}, ${f(fa.vac.position.y)}, ${f(fa.vac.position.z)})`);
    L.push(fmtBB('  挂载后 vac bbox', fa.vac));
    const J6 = fa.rigs.J6;
    const loc = vp.clone().applyMatrix4(new T.Matrix4().copy(J6.matrixWorld).invert());
    L.push(`  吸附端 J6 局部 = (${f(loc.x, 5)}, ${f(loc.y, 5)}, ${f(loc.z, 5)})`);
    // 吸盘外廓（用于判断盖子/盒口净空）
    const vbb = new T.Box3().setFromObject(fa.vac);
    const corners = [];
    for (const x of [vbb.min.x, vbb.max.x]) for (const z of [vbb.min.z, vbb.max.z]) corners.push(new T.Vector3(x, vbb.max.y, z));
    L.push(`  吸盘 bbox 顶面四角到轴线的最大半径 = ${f(Math.max(...corners.map(c => Math.hypot(c.x - vp.x, c.z - vp.z))) * 1000, 1)} mm`);
    fa.setVacMounted(false);
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
