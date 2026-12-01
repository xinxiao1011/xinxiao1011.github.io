// 探针：pla 合批（白色爪指）几何真实包络 + 干净近景取景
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
const OUT = path.join(ROOT, '_checks', 'ref');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => server.listen(9315, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 1000 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9315/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  // ---- 数值：读 pla 合批几何的顶点，按 x 聚类出两片爪指的真实尺寸 ----
  const info = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE;
    const v = window.__twin;
    const g = v.unloadArm.meshes.pla.geometry;
    const pos = g.attributes.position;
    const K = 0.00238555, OX = 0.908, OY = 1.6979, OZ = 2.177;
    // 转回局部 mm
    let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    const xs = [];
    for (let i = 0; i < pos.count; i++) {
      const x = (pos.getX(i) - OX) / K, y = (pos.getY(i) - OY) / K, z = (pos.getZ(i) - OZ) / K;
      mn = [Math.min(mn[0], x), Math.min(mn[1], y), Math.min(mn[2], z)];
      mx = [Math.max(mx[0], x), Math.max(mx[1], y), Math.max(mx[2], z)];
      xs.push(x);
    }
    // x 直方图（1mm 一档）判断是否有两组
    const hist = {};
    xs.forEach(x => { const k = Math.round(x); hist[k] = (hist[k] || 0) + 1; });
    const keys = Object.keys(hist).map(Number).sort((a, b) => a - b);
    // 找断档：相邻有值的 x 间隔 > 5mm 视为两组
    const gaps = [];
    for (let i = 1; i < keys.length; i++) if (keys[i] - keys[i - 1] > 5) gaps.push([keys[i - 1], keys[i]]);
    return {
      verts: pos.count,
      min: mn.map(n => +n.toFixed(1)), max: mx.map(n => +n.toFixed(1)),
      xmin: keys[0], xmax: keys[keys.length - 1], gaps,
      // 更细：按 y 也报一次
      bboxMM: { x: [+mn[0].toFixed(1), +mx[0].toFixed(1)], y: [+mn[1].toFixed(1), +mx[1].toFixed(1)], z: [+mn[2].toFixed(1), +mx[2].toFixed(1)] },
    };
  }).catch(e => ({ err: e.message }));

  console.log('pla 合批顶点数', info.verts);
  console.log('局部包络(mm) x', info.bboxMM && info.bboxMM.x, ' y', info.bboxMM && info.bboxMM.y, ' z', info.bboxMM && info.bboxMM.z);
  console.log('x 断档', JSON.stringify(info.gaps));

  // ---- 干净取景：只留下料机械手 + 隐藏所有标签/叠加层 ----
  await pg.evaluate(() => {
    document.querySelectorAll('[class*="label"],[class*="overlay"],[class*="tag"],[class*="panel"],[class*="hud"],[class*="badge"]').forEach(e => { e.style.display = 'none'; });
    const v = window.__twin;
    v.scene.traverse(o => {
      if (o.isCSS2DObject || o.isSprite || o.type === 'Sprite') o.visible = false;
      if (o.isMesh && o.material && o.material.map && o.material.map.image && o.material.map.image.tagName === 'CANVAS' && o.name && /label/i.test(o.name)) o.visible = false;
    });
    // 只保留 下料机械手
    const keep = v.scene.getObjectByName('下料机械手');
    v.scene.traverse(o => { if (o.isMesh && !keep.getObjectById(o.id)) o.visible = false; });
    v.scene.getObjectByName('下料机械手').position.x += 0.0;
  });

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(450);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, n + '.png') }); console.log('  ' + n); };
  const K = 0.00238555, OX = 0.908, OY = 1.6979, OZ = 2.177;
  const W = (x, y, z) => [OX + x * K, OY + y * K, OZ + z * K];

  // 末端整体（y 20..175）
  const T = W(97, 96, -26);
  await cam([T[0], T[1] + 0.005, T[2] - 0.26], T, 32);        await shot('jaw80_front');
  await cam([T[0] + 0.26, T[1], T[2]], T, 32);                await shot('jaw80_plusX');
  await cam([T[0] - 0.26, T[1] + 0.02, T[2]], T, 32);         await shot('jaw80_minusX');
  await cam([T[0] + 0.16, T[1] + 0.16, T[2] - 0.18], T, 34);  await shot('jaw80_iso');
  // 爪口仰视
  const J = W(97, 40, -26);
  await cam([J[0] + 0.02, J[1] - 0.19, J[2] - 0.13], J, 30);  await shot('jaw80_below');
  // 爪指特写（正对）
  await cam([T[0], W(0, 44, 0)[1], T[2] - 0.13], W(97, 44, -26), 26); await shot('jaw80_close');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
