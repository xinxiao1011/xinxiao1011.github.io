// 流程六几何实测：加热台（工装72）、台面01、盖子台上的盒子内腔、夹爪外廓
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
  await new Promise(r => server.listen(9255, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 820 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9255/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = n => (n == null ? 'null' : +n.toFixed(5));
    const bb = o => { const b = new T.Box3().setFromObject(o); return { mn: [f(b.min.x), f(b.min.y), f(b.min.z)], mx: [f(b.max.x), f(b.max.y), f(b.max.z)] }; };

    /* ① 名字候选 */
    const names = [];
    v.root.traverse(o => { if (o.name && /台面|加热|工装7[0-9]|工装4[0-9]/.test(o.name)) names.push(o.name); });
    L.push('候选节点: ' + [...new Set(names)].join(' | '));

    /* 射线工具 */
    const rc = new T.Raycaster();
    const hitDown = (objs, x, z, y0) => {
      rc.set(new T.Vector3(x, y0, z), new T.Vector3(0, -1, 0));
      const hs = rc.intersectObjects(objs, true).filter(h => h.point.y < y0 - 1e-6);
      return hs.length ? hs[0].point.y : null;
    };
    const hitUp = (objs, x, z, y0) => {
      rc.set(new T.Vector3(x, y0, z), new T.Vector3(0, 1, 0));
      const hs = rc.intersectObjects(objs, true);
      return hs.length ? hs[0].point.y : null;
    };
    v.scene.updateMatrixWorld(true);

    /* ② 加热台 工作台_工装72 */
    const ht = v.root.getObjectByName('工作台_工装72');
    if (ht) {
      L.push('加热台 工装72 bb ' + JSON.stringify(bb(ht)));
      const B = bb(ht);
      const cx = (B.mn[0] + B.mx[0]) / 2, cz = (B.mn[2] + B.mx[2]) / 2;
      L.push(`  中心 (${f(cx)}, ${f(cz)})  尺寸 ${f(B.mx[0] - B.mn[0])} × ${f(B.mx[2] - B.mn[2])} 高 ${f(B.mx[1] - B.mn[1])}`);
      // 顶面高度扫一排
      const row = [];
      for (const dx of [-0.06, -0.03, 0, 0.03, 0.06]) row.push(f(hitDown([ht], cx + dx, cz, 2.6)));
      L.push('  顶面扫描 y（中心 z）: ' + row.join(', '));
      const row2 = [];
      for (const dz of [-0.06, -0.03, 0, 0.03, 0.06]) row2.push(f(hitDown([ht], cx, cz + dz, 2.6)));
      L.push('  顶面扫描 y（中心 x）: ' + row2.join(', '));
      const top = hitDown([ht], cx, cz, 2.6);
      // 正上方遮挡
      const upAll = hitUp(v.batches.concat([v.root]), cx, cz, top + 0.002);
      L.push(`  顶面上方首个遮挡 y=${upAll === null ? 'null' : f(upAll)}`);
    } else L.push('加热台 工装72 未找到');

    /* ③ 台面01 */
    const tp = v.root.getObjectByName('工作台_台面01');
    if (tp) {
      L.push('台面01 bb ' + JSON.stringify(bb(tp)));
      const B = bb(tp);
      const cx = (B.mn[0] + B.mx[0]) / 2, cz = (B.mn[2] + B.mx[2]) / 2;
      L.push(`  中心 (${f(cx)}, ${f(cz)})  尺寸 ${f(B.mx[0] - B.mn[0])} × ${f(B.mx[2] - B.mn[2])} 高 ${f(B.mx[1] - B.mn[1])}`);
      const row = [];
      for (const dx of [-0.12, -0.06, 0, 0.06, 0.12]) row.push(f(hitDown([tp], cx + dx, cz, 2.4)));
      L.push('  顶面扫描 y（中心 z）: ' + row.join(', '));
      const row2 = [];
      for (const dz of [-0.12, -0.06, 0, 0.06, 0.12]) row2.push(f(hitDown([tp], cx, cz + dz, 2.4)));
      L.push('  顶面扫描 y（中心 x）: ' + row2.join(', '));
    } else L.push('台面01 未找到');

    /* ④ 盒子（流程一放到固定台的那只，盖子已被流程二取走） */
    fa.reset();
    fa.box.visible = true;
    fa.box.position.set(0.4165, 2.0685, 0.1233);
    v.scene.updateMatrixWorld(true);
    L.push('盒子(FLOW_BOX) bb ' + JSON.stringify(bb(fa.box)));
    const B = bb(fa.box);
    const cx = (B.mn[0] + B.mx[0]) / 2, cz = (B.mn[2] + B.mx[2]) / 2;
    L.push(`  中心 (${f(cx)}, ${f(cz)})  外形 ${f(B.mx[0] - B.mn[0])} × ${f(B.mx[2] - B.mn[2])} 高 ${f(B.mx[1] - B.mn[1])}`);
    // 内腔：中心下探
    L.push(`  内腔底面（中心）y=${f(hitDown([fa.box], cx, cz, B.mx[1] + 0.02))}`);
    // 横向扫内壁：从中心向外打水平射线
    const rcH = (dir, x, z, y) => {
      rc.set(new T.Vector3(x, y, z), dir);
      const hs = rc.intersectObjects([fa.box], true);
      return hs.length ? hs[0].distance : null;
    };
    const yProbe = (B.mn[1] + B.mx[1]) / 2;
    L.push(`  内壁（y=${f(yProbe)}，从中心）: +x ${f(rcH(new T.Vector3(1, 0, 0), cx, cz, yProbe))} / -x ${f(rcH(new T.Vector3(-1, 0, 0), cx, cz, yProbe))} / +z ${f(rcH(new T.Vector3(0, 0, 1), cx, cz, yProbe))} / -z ${f(rcH(new T.Vector3(0, 0, -1), cx, cz, yProbe))}`);
    // 内壁在不同高度
    for (const yy of [B.mn[1] + 0.01, B.mn[1] + 0.03, B.mx[1] - 0.01]) {
      L.push(`  y=${f(yy)} 内壁 +x ${f(rcH(new T.Vector3(1, 0, 0), cx, cz, yy))} -x ${f(rcH(new T.Vector3(-1, 0, 0), cx, cz, yy))} +z ${f(rcH(new T.Vector3(0, 0, 1), cx, cz, yy))} -z ${f(rcH(new T.Vector3(0, 0, -1), cx, cz, yy))}`);
    }

    /* ⑤ 散热器+芯片现状（流程五结束后） */
    fa.takeHeat();
    fa.heat.position.set(0.533, 2.0179, -0.122);
    v.scene.updateMatrixWorld(true);
    L.push('散热器 bb ' + JSON.stringify(bb(fa.heatSink)));

    /* ⑥ 夹爪外廓（挂上后，闭合/张开） */
    fa.setToolMounted(true);
    fa.setGrip(0); v.scene.updateMatrixWorld(true);
    const g0 = new T.Box3();
    for (const n of ['补_夹爪_指-1', '补_夹爪_指1', '补_夹爪_爪头-1', '补_夹爪_爪头1']) {
      const o = v.root.getObjectByName(n); if (o) { const b2 = new T.Box3().setFromObject(o); g0.union(b2); }
    }
    L.push(`夹爪爪部外廓(闭合) x ${f(g0.min.x)}~${f(g0.max.x)} (宽 ${f(g0.max.x - g0.min.x)})  z ${f(g0.min.z)}~${f(g0.max.z)}`);
    const gp = fa.gripPoint();
    L.push(`gripPoint (${f(gp.x)}, ${f(gp.y)}, ${f(gp.z)})`);
    fa.setToolMounted(false);

    /* ⑦ 台面01 与加热台相对关系 */
    if (ht && tp) {
      const H = bb(ht), P = bb(tp);
      L.push(`相对：加热台中心 (${f((H.mn[0] + H.mx[0]) / 2)}, ${f((H.mn[2] + H.mx[2]) / 2)}) / 台面01 中心 (${f((P.mn[0] + P.mx[0]) / 2)}, ${f((P.mn[2] + P.mx[2]) / 2)})`);
    }
    return L;
  });

  out.forEach(l => console.log(l));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})();
