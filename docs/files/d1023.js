// 流程五·几何实测：散热器/芯片/胶线在盖子台的实际包围盒 + 吸盘挂上法兰后的世界尺寸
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
  await new Promise(r => server.listen(9270, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9270/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const r = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, f = n => +n.toFixed(5);
    const bb = o => { const b2 = new T.Box3().setFromObject(o); return { min: [f(b2.min.x), f(b2.min.y), f(b2.min.z)], max: [f(b2.max.x), f(b2.max.y), f(b2.max.z)] }; };
    const out = {};

    // ① J6 世界缩放 / 挂接偏移
    out.j6Scale = f(fa.rigs.J6.getWorldScale(new T.Vector3()).x, 6);

    // ② 把散热器搬到 HEAT.chip（模拟流程四落位），量包围盒
    fa.takeHeat();
    fa.heat.position.set(0.5330, 2.0202, -0.1220);
    fa.heat.rotation.set(0, 0, 0);
    v.scene.updateMatrixWorld(true);
    out.heatAtChip = bb(fa.heat);
    out.heatSize = [f(out.heatAtChip.max[0] - out.heatAtChip.min[0]),
                    f(out.heatAtChip.max[1] - out.heatAtChip.min[1]),
                    f(out.heatAtChip.max[2] - out.heatAtChip.min[2])];

    // ③ 芯片载体 / 芯片实体 / 胶线
    out.chipGroupPos = [f(fa.chip.position.x), f(fa.chip.position.y), f(fa.chip.position.z)];
    out.chipBox = bb(fa.chip);
    out.glueBox = bb(fa.glue);

    // ④ 吸盘：挂上法兰后与静止时的尺寸对比（检查挂接是否改变尺度）
    out.vacHomeBox = bb(fa.vac);
    fa.setVacMounted(true);
    v.root.updateMatrixWorld(true);
    out.vacMountedBox = bb(fa.vac);
    const lz = new T.Vector3(0, 0, 0.1063);
    out.vacLocalZ = 0.1063;
    // 量「吸附面」相对 J6 原点的世界距离
    fa.setPose({ j1: 1.3265, j2: 0.6122, j3: 0.7073, j5: 0.2513 });
    const j6p = fa.rigs.J6.getWorldPosition(new T.Vector3());
    const vp = fa.vacPoint();
    out.j6World = [f(j6p.x), f(j6p.y), f(j6p.z)];
    out.vacPointAtSeatC = [f(vp.x), f(vp.y), f(vp.z)];
    out.faceDrop = f(j6p.y - vp.y);

    // 先把手臂收回原位、卸下吸盘，再做净空射线（否则量到的是手臂自己）
    fa.setVacMounted(false);
    fa.setPose({ j1: 0.2098, j2: -0.2738, j3: 0.6670, j5: 1.1776 });
    v.root.updateMatrixWorld(true);

    // ⑤ 从散热器顶面竖直向上打射线，看上方净空（法兰 Φ158.5 需要 r≈0.08 的通道）
    const meshes = [];
    v.root.traverse(o => { if (o.isMesh && o.geometry) meshes.push(o); });
    v.batches.forEach(m => meshes.push(m));
    const skip = new Set([fa.heat, fa.heatSink, fa.vac, fa.chip, fa.glue]);
    const rc = new T.Raycaster();
    const up = (x, z, from) => {
      rc.set(new T.Vector3(x, from, z), new T.Vector3(0, 1, 0)); rc.far = 1.2;
      const h = rc.intersectObjects(meshes, false).filter(o => !skip.has(o.object) && !skip.has(o.object.parent))[0];
      return h ? { hit: f(h.point.y), name: h.object.name || h.object.parent?.name } : null;
    };
    out.upCenter = up(0.533, -0.122, 2.0790);
    out.upRing = {};
    for (const [dx, dz] of [[0.06, 0], [-0.06, 0], [0, 0.06], [0, -0.06], [0.045, 0.045], [-0.045, -0.045]]) {
      out.upRing[dx + ',' + dz] = up(0.533 + dx, -0.122 + dz, 2.0790);
    }

    // ⑥ 芯片顶面实测（在芯片中心附近向下打，跳过散热器）
    const dn = (x, z, from) => {
      rc.set(new T.Vector3(x, from, z), new T.Vector3(0, -1, 0)); rc.far = 0.12;
      const h = rc.intersectObjects(meshes, false).filter(o => !skip.has(o.object) && !skip.has(o.object.parent))[0];
      return h ? { y: f(h.point.y), name: h.object.name || h.object.parent?.name } : null;
    };
    out.downChip = dn(0.533, -0.122, 2.0750);
    out.downChip2 = dn(0.560, -0.145, 2.0750);

    fa.setVacMounted(false);
    fa.returnHeat();
    return out;
  });

  console.log(JSON.stringify(r, null, 1));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})();
