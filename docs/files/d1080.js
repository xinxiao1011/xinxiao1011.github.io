// 推料台/散热器/传送带 空间关系实测：判断哪个水平方向能出料、气缸装在哪儿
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
  await new Promise(r => server.listen(9266, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9266/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1300);

  const r = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, f = n => +n.toFixed(4);
    const out = {};
    const worldBB = o => {
      const b = new T.Box3().setFromObject(o);
      return { min: [f(b.min.x), f(b.min.y), f(b.min.z)], max: [f(b.max.x), f(b.max.y), f(b.max.z)],
               size: [f(b.max.x - b.min.x), f(b.max.y - b.min.y), f(b.max.z - b.min.z)] };
    };
    const get = n => v.root.getObjectByName(n) || v.scene.getObjectByName(n);

    out.parts = {};
    for (const n of ['工作台_工装05', '工作台_工装13', '工作台_工装10', '工作台_台面04',
                     '工作台_工装130', '工作台_工装131', '工作台_工装132', '工作台_工装133']) {
      const o = get(n);
      out.parts[n] = o ? worldBB(o) : null;
    }

    // 射线：从散热器中心朝 5 个方向
    const meshes = [];
    v.root.traverse(o => { if (o.isMesh && o.visible !== false && o.geometry) meshes.push(o); });
    v.batches.forEach(m => meshes.push(m));
    const rc = new T.Raycaster();
    const origin = new T.Vector3(0.9073, 2.0560, -0.1653);
    const dirs = { 'pz(+z)': [0, 0, 1], 'nz(-z)': [0, 0, -1], 'px(+x)': [1, 0, 0], 'nx(-x)': [-1, 0, 0], 'py(+y)': [0, 1, 0], 'ny(-y)': [0, -1, 0] };
    out.rays = {};
    for (const k in dirs) {
      const d = new T.Vector3(...dirs[k]).normalize();
      rc.set(origin, d); rc.far = 3;
      const hits = rc.intersectObjects(meshes, false)
        .filter(h => h.object !== get('工作台_工装10'))
        .slice(0, 4)
        .map(h => ({ at: f(h.distance), obj: (h.object.name || '(batch)') + (h.object.userData.isBatch ? '[B]' : '') }));
      out.rays[k] = hits;
    }

    // 井筒内竖直扫描：在件前方/后方若干位置，从 y 2.20 往下打，看有没有"顶"盖住
    const colProbe = [];
    for (const z of [-0.30, -0.24, -0.19, -0.165, -0.12, -0.06, 0.0, 0.06]) {
      for (const x of [0.9073]) {
        rc.set(new T.Vector3(x, 2.30, z), new T.Vector3(0, -1, 0)); rc.far = 1.0;
        const hs = rc.intersectObjects(meshes, false).filter(h => h.object !== get('工作台_工装10'));
        colProbe.push({ x, z, top: hs.length ? f(2.30 - hs[0].distance) : null, obj: hs.length ? (hs[0].object.name || '(batch)') : null });
      }
    }
    out.topDown = colProbe;

    // 默认相机下 ±x / ±z 的屏幕方向（判断"向左"对应哪个世界方向）
    const cam = v.camera;
    const camPos = cam.position.toArray().map(f), tgt = v.controls.target.toArray().map(f);
    const proj = (wx, wy, wz) => {
      const a = new T.Vector3(0, 0, 0).project(cam), c = new T.Vector3(wx, wy, wz).project(cam);
      return [(c.x - a.x), -(c.y - a.y)];   // 屏幕 dx 右为正, dy 下为正
    };
    out.cam = { pos: camPos, target: tgt };
    out.screenDirs = {};
    for (const [k, vec] of Object.entries({ '+x': [0.4, 0, 0], '-x': [-0.4, 0, 0], '+z': [0, 0, 0.4], '-z': [0, 0, -0.4] })) {
      const p = proj(vec[0], vec[1], vec[2]);
      out.screenDirs[k] = { dx: f(p[0]), dy: f(p[1]), 判定: p[0] < -0.02 ? '左' : (p[0] > 0.02 ? '右' : '近垂直') };
    }
    return out;
  });

  console.log('=== 部件包围盒 ===');
  for (const k in r.parts) console.log(' ' + k + ' ' + JSON.stringify(r.parts[k]));
  console.log('\n=== 散热器中心向外射线（distance m） ===');
  for (const k in r.rays) console.log(' ' + k + ' ' + JSON.stringify(r.rays[k]));
  console.log('\n=== 各个 z 位置从上往下打（看顶盖） ===');
  r.topDown.forEach(t => console.log(' z=' + t.z + ' 命中顶面 y=' + t.top + ' ' + t.obj));
  console.log('\n=== 默认相机 ===');
  console.log(' pos=' + JSON.stringify(r.cam.pos) + ' target=' + JSON.stringify(r.cam.target));
  for (const k in r.screenDirs) console.log(' ' + k + ' → 屏幕 dx=' + r.screenDirs[k].dx + ' dy=' + r.screenDirs[k].dy + '  ' + r.screenDirs[k].判定);
  console.log('\npageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
