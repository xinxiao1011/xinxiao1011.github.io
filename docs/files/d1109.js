// 流程六几何（二）：盒子去盖后的内腔与盒口、加热台盘面范围、台面01 候选落点净空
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
  await new Promise(r => server.listen(9257, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9257/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  const out = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = n => (n == null ? 'null' : +n.toFixed(5));
    const rc = new T.Raycaster();
    const down = (objs, x, z, y0) => {
      rc.set(new T.Vector3(x, y0, z), new T.Vector3(0, -1, 0));
      const h = rc.intersectObjects(objs, true).filter(o => o.point.y < y0 - 1e-6);
      return h.length ? h[0] : null;
    };
    const up = (objs, x, z, y0) => {
      rc.set(new T.Vector3(x, y0, z), new T.Vector3(0, 1, 0));
      const h = rc.intersectObjects(objs, true);
      return h.length ? h[0] : null;
    };

    /* ① 盒子：先把盒盖取走（流程二做过），再量内腔 */
    fa.reset();
    fa.box.visible = true;
    fa.box.position.set(0.4165, 2.0685, 0.1233);
    const tookLid = fa.takeLid();
    v.scene.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(fa.box);
    L.push(`盒子(去盖) bb x ${f(bb.min.x)}~${f(bb.max.x)} y ${f(bb.min.y)}~${f(bb.max.y)} z ${f(bb.min.z)}~${f(bb.max.z)}  取盖=${tookLid}`);
    const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
    // 盒口：在四角略靠内的位置向下打，第一条命中若是「很浅」说明打到盒口沿
    const probeOpen = (dx, dz) => {
      const h = down([fa.box], cx + dx, cz + dz, bb.max.y + 0.03);
      return h ? f(h.point.y) : 'null';
    };
    L.push('盒口网格（y 第一条命中，中心附近应为盒底）:');
    for (const dz of [-0.045, -0.02, 0, 0.02, 0.045]) {
      const row = [];
      for (const dx of [-0.045, -0.02, 0, 0.02, 0.045]) row.push(probeOpen(dx, dz));
      L.push('  z=' + f(cz + dz) + ' → ' + row.join('  '));
    }
    // 内壁（在盒口下方 10 mm 处横向扫）
    const yIn = bb.max.y - 0.012;
    const wall = (dir, y) => {
      rc.set(new T.Vector3(cx, y, cz), dir);
      const h = rc.intersectObjects([fa.box], true);
      return h.length ? f(h[0].distance) : 'null';
    };
    for (const yy of [bb.max.y - 0.004, bb.max.y - 0.012, bb.max.y - 0.030, bb.max.y - 0.060]) {
      L.push(`  y=${f(yy)} 内壁 +x ${wall(new T.Vector3(1, 0, 0), yy)} -x ${wall(new T.Vector3(-1, 0, 0), yy)} +z ${wall(new T.Vector3(0, 0, 1), yy)} -z ${wall(new T.Vector3(0, 0, -1), yy)}`);
    }
    // 盒内底面
    const hb = down([fa.box], cx, cz, bb.max.y + 0.03);
    L.push(` 盒内底面 y=${hb ? f(hb.point.y) : 'null'}`);

    /* ② 加热台盘面范围（工装72） */
    const ht = v.root.getObjectByName('工作台_工装72');
    const hbb = new T.Box3().setFromObject(ht);
    const hx = (hbb.min.x + hbb.max.x) / 2, hz = (hbb.min.z + hbb.max.z) / 2;
    L.push(`加热台中心 (${f(hx)}, ${f(hz)})  bb y ${f(hbb.min.y)}~${f(hbb.max.y)}`);
    const rowH = [];
    for (const dx of [-0.10, -0.07, -0.04, 0, 0.04, 0.07, 0.10]) {
      const h = down([ht], hx + dx, hz, hbb.max.y + 0.05);
      rowH.push(h ? f(h.point.y) : 'null');
    }
    L.push(' 盘面 y 沿 x: ' + rowH.join(', '));
    const rowH2 = [];
    for (const dz of [-0.10, -0.07, -0.04, 0, 0.04, 0.07, 0.10]) {
      const h = down([ht], hx, hz + dz, hbb.max.y + 0.05);
      rowH2.push(h ? f(h.point.y) : 'null');
    }
    L.push(' 盘面 y 沿 z: ' + rowH2.join(', '));
    // 上方遮挡（整场）
    const upH = up(v.scene.children, hx, hz, hbb.max.y + 0.003);
    L.push(` 盘面上方首个遮挡: ${upH ? f(upH.point.y) + ' (' + upH.object.name + ')' : 'null'}`);

    /* ③ 台面01 候选点：加热台 +z 侧（默认视角的"前面"）与 -z 侧 */
    const tp = v.root.getObjectByName('工作台_台面01');
    const cands = [
      ['+z 0.75', -0.528, 0.75], ['+z 0.70', -0.528, 0.70], ['+z 0.80', -0.528, 0.80],
      ['-z 0.05', -0.528, 0.05], ['+x 0.75', -0.75, 0.75],
    ];
    for (const [nm, x, z] of cands) {
      const h = down([tp], x, z, 2.0);
      const u = up(v.scene.children, x, z, (h ? h.point.y : 1.72) + 0.002);
      L.push(`台面01 候选 ${nm} (${f(x)}, ${f(z)})  地面 y=${h ? f(h.point.y) : 'null'}  上方遮挡 ${u ? f(u.point.y) + ' (' + u.object.name + ')' : 'null'}`);
    }
    return L;
  });

  out.forEach(l => console.log(l));

  // 视觉核对：去盖盒子的近景
  await pg.evaluate(() => {
    const v = window.__twin, c = v.camera;
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    c.fov = 24; c.updateProjectionMatrix(); c.position.set(0.78, 2.42, 0.52);
    v.controls.target.set(0.417, 2.06, 0.123); v.controls.update();
    c.lookAt(0.417, 2.06, 0.123); c.updateMatrixWorld(true);
  });
  await wait(500);
  await pg.screenshot({ path: path.join(ROOT, '_checks/_f6_box_open.png') });

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})();
