// 流程四探测 ②：推料台前壁开口 / 散热器外形 / 校准斜台斜面剖面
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
  await new Promise(r => server.listen(9232, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9232/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, f = n => +n.toFixed(4), L = [];
    const rc = new T.Raycaster();
    const vis = o => { let p = o; while (p) { if (!p.visible) return false; p = p.parent; } return true; };

    // ---------- ① 推料台前壁扫描：在散热器高度，从台内朝 +z 打射线 ----------
    const g13 = v.scene.getObjectByName('工作台_工装13');
    const g05 = v.scene.getObjectByName('工作台_工装05');
    const g10 = v.scene.getObjectByName('工作台_工装10');
    const g105 = v.scene.getObjectByName('工作台_工装105');
    [g13, g05, g10, g105].forEach(o => { if (o) { o.visible = true; let p = o.parent; while (p) { p.visible = true; p = p.parent; } } });

    // 散热器尺寸剖面：沿 x / y / z 的厚度直方图（判断翅片方向）
    const bb10 = new T.Box3().setFromObject(g10);
    L.push(`散热器 bb x ${f(bb10.min.x)}~${f(bb10.max.x)} y ${f(bb10.min.y)}~${f(bb10.max.y)} z ${f(bb10.min.z)}~${f(bb10.max.z)}`);

    // 前壁：从 z -0.45 沿 +z 打，x 取散热器中心，y 取 2.055
    const shootZ = (x, y, z0, part) => {
      rc.set(new T.Vector3(x, y, z0), new T.Vector3(0, 0, 1));
      const hits = rc.intersectObject(part, true).filter(h => h.object.isMesh);
      return hits.slice(0, 8).map(h => f(h.point.z));
    };
    L.push(`工装05 前壁(z 扫描, y=2.055, x=0.907): ${JSON.stringify(shootZ(0.907, 2.055, -0.45, g05))}`);
    L.push(`工装05 前壁(z 扫描, y=2.30 , x=0.907): ${JSON.stringify(shootZ(0.907, 2.30, -0.45, g05))}`);
    L.push(`工装05 前壁(z 扫描, y=1.80 , x=0.907): ${JSON.stringify(shootZ(0.907, 1.80, -0.45, g05))}`);
    // 顶面：从上方沿 -y 打在散热器中心，看有没有"井口"
    rc.set(new T.Vector3(0.907, 3.0, -0.165), new T.Vector3(0, -1, 0));
    const topHits = rc.intersectObjects([g13, g05, g10], true).filter(h => h.object.isMesh)
      .map(h => h.object.name + '@' + f(h.point.y));
    L.push(`井口竖射线: ${JSON.stringify(topHits.slice(0, 8))}`);

    // ---------- ② 校准斜台斜面剖面：沿 z 每 30 mm 打竖射线 ----------
    const prof = [];
    for (let z = 0.49; z <= 0.94; z += 0.03) {
      rc.set(new T.Vector3(0.444, 2.6, z), new T.Vector3(0, -1, 0));
      const h = rc.intersectObject(g105, true).filter(k => k.object.isMesh);
      prof.push([f(z), h[0] ? f(h[0].point.y) : null]);
    }
    L.push('校准斜台 z→顶面y 剖面: ' + JSON.stringify(prof));
    // 沿 x 也打一遍（看斜面是沿 z 还是沿 x 抬升）
    const profX = [];
    for (let x = 0.33; x <= 0.56; x += 0.02) {
      rc.set(new T.Vector3(x, 2.6, 0.709), new T.Vector3(0, -1, 0));
      const h = rc.intersectObject(g105, true).filter(k => k.object.isMesh);
      profX.push([f(x), h[0] ? f(h[0].point.y) : null]);
    }
    L.push('校准斜台 x→顶面y 剖面: ' + JSON.stringify(profX));

    // 斜台上方有没有别的件挡着（自 3.0 向下，排除斜台自身）
    rc.set(new T.Vector3(0.444, 3.0, 0.709), new T.Vector3(0, -1, 0));
    const above = rc.intersectObjects(v.scene.children, true).filter(h => h.object.isMesh && h.object !== g105 && !g105.getObjectById(h.object.id)).slice(0, 5)
      .map(h => ({ n: h.object.name, y: f(h.point.y), cn: h.object.userData.cn || '' }));
    L.push('斜台正上方命中: ' + JSON.stringify(above));

    // 推料台正上方（y 3.0 向下，排除推料台自身 + 散热器）
    rc.set(new T.Vector3(0.907, 3.0, -0.165), new T.Vector3(0, -1, 0));
    const above2 = rc.intersectObjects(v.scene.children, true).filter(h => h.object.isMesh
      && !/工装13|工装05|工装10|工装130|工装131|工装132|工装133/.test(h.object.name)).slice(0, 5)
      .map(h => ({ n: h.object.name, y: f(h.point.y) }));
    L.push('推料台正上方命中: ' + JSON.stringify(above2));

    // ---------- ③ 传送带带面：x/z 范围与顶面高度 ----------
    const deck = v.scene.getObjectByName('工作台_台面04');
    if (deck) {
      deck.updateWorldMatrix(true, false);
      const db = new T.Box3().setFromObject(deck);
      L.push(`带面 bb x ${f(db.min.x)}~${f(db.max.x)} y ${f(db.min.y)}~${f(db.max.y)} z ${f(db.min.z)}~${f(db.max.z)}`);
      // 带面顶沿 z 采样
      const pz = [];
      for (let z = -0.14; z <= 1.60; z += 0.10) {
        rc.set(new T.Vector3(0.914, 2.6, z), new T.Vector3(0, -1, 0));
        const h = rc.intersectObject(deck, true).filter(k => k.object.isMesh);
        pz.push([f(z), h[0] ? f(h[0].point.y) : null]);
      }
      L.push('带面 z→顶面y: ' + JSON.stringify(pz));
    }

    // ---------- ④ 末端放置台夹爪原位 ----------
    L.push(`TOOL 原位 = (${f(v.flowAction.toolHome.x)}, ${f(v.flowAction.toolHome.y)}, ${f(v.flowAction.toolHome.z)})`);

    // ---------- ⑤ 只显示推料台 + 散热器 + 斜台，拍近景 ----------
    const keep = new Set();
    [g13, g05, g10, g105].forEach(o => o && keep.add(o));
    v.scene.traverse(o => { if (o.isMesh) { if (!keep.has(o)) o.visible = false; } });
    // 保留灯光/相机（非 Mesh 不受影响）
    return L.join('\n');
  });
  console.log(out);

  // 拍推料台近景（侧前方，能看见前壁与散热器）
  const shots = [
    ['_p4_push_front.png', [1.42, 2.30, 0.62], [0.905, 2.10, -0.17], 30],
    ['_p4_push_top.png', [0.905, 3.05, 0.42], [0.905, 2.30, -0.17], 30],
    ['_p4_push_side.png', [1.60, 2.20, -0.18], [0.905, 2.15, -0.18], 28],
    ['_p4_calib.png', [0.444, 2.62, 1.28], [0.444, 2.02, 0.70], 30],
  ];
  for (const [n, p, t, fv] of shots) {
    await pg.evaluate((p, t, fv) => {
      const v = window.__twin, cam = v.camera;
      cam.fov = fv; cam.updateProjectionMatrix(); cam.position.set(p[0], p[1], p[2]);
      if (v.controls) { v.controls.minDistance = 0.01; v.controls.maxDistance = 300; v.controls.target.set(t[0], t[1], t[2]); v.controls.update(); }
      cam.lookAt(t[0], t[1], t[2]); cam.updateMatrixWorld(true);
    }, p, t, fv);
    await wait(420); await pg.screenshot({ path: ROOT + '/' + n });
  }
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
