// 流程四穿模检测：逐帧取散热器底面采样点，量"底面到下方实体表面"的间隙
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
  await new Promise(r => server.listen(9242, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 860 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9242/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const r = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = n => +n.toFixed(4);
    const rc = new T.Raycaster();
    const hide = new Set();
    fa.trigger();
    // 先快进到流程四开始
    let g = 0;
    while (fa.active && fa.stage < 3 && g < 9000) { fa.update(0.02); g++; }

    // 采样：散热器 8 个角 + 底面中心，逐一从上方竖直下打（先藏散热器与机器人）
    let worst = null, bad = 0, frames = 0;
    const samples = [];
    const pts = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) pts.push([sx, sz]);
    pts.push([0, 0]);

    // 只对这些实体做射线（全场景遍历太慢）
    const TARGETS = (v.batches || []).slice();
    for (const n of ['工作台_台面04', '工作台_工装45', '工作台_工装105', '工作台_工装13',
                     '工作台_工装05', '工作台_工装01', '工作台_台面01']) {
      const o = v.root.getObjectByName(n) || v.scene.getObjectByName(n);
      if (o) TARGETS.push(o);
    }
    if (v.stageChip) TARGETS.push(v.stageChip);
    for (const o of (v.stageChips || [])) if (!TARGETS.includes(o)) TARGETS.push(o);

    const probe = () => {
      const o = fa.heatSink;
      o.visible = false;
      fa.heat.visible = true;                 // 保持组可见性以便其它部件正常
      const G = fa.heat;
      const half = 0.0441;
      const res = [];
      for (const [ux, uz] of pts) {
        // 局部点 → 世界（考虑 rot.z）
        const lx = ux * half, lz = uz * half;
        const cs = Math.cos(G.rotation.z), sn = Math.sin(G.rotation.z);
        const wx = G.position.x + lx * cs, wz = G.position.z + lz;
        const wy = G.position.y + lx * sn;
        rc.set(new T.Vector3(wx, 3.4, wz), new T.Vector3(0, -1, 0));
        const hits = rc.intersectObjects(TARGETS, true).filter(h => {
          if (!h.object.isMesh) return false;
          if (h.object === o) return false;
          if (/散热器/.test(h.object.name)) return false;
          let p = h.object, inRig = false;
          while (p) {
            if (!p.visible) return false;
            if (/^RIG_J/.test(p.name || '')) inRig = true;
            p = p.parent;
          }
          return !inRig;
        });
        // 只认「落在件底面以下」的命中（上方挡住射线的机器人/夹爪不算）
        const h = hits.find(k => k.point.y < G.position.y - 0.0005);
        res.push(h ? f(h.point.y) : null);
      }
      o.visible = true;
      return res;
    };

    while (fa.active && g < 12000) {
      fa.update(0.02); g++;
      if (fa.stage !== 3) continue;
      // 只测「件在场景里自由或贴面」的时刻；被夹爪举着时下方是空的，跳过
      frames++;
      if (frames % 4 !== 0) continue;
      const G = fa.heat;
      const ys = probe();
      const base = G.position.y;
      ys.forEach((y, k) => {
        if (y === null) return;
        const gap = base - y;
        if (gap < -0.0015) {                     // 底面低于下方实体 → 穿模
          bad++;
          if (!worst || gap < worst.gap) worst = { seg: fa.seg, gap: f(gap), floor: y, base: f(base), k };
        }
      });
      if (fa.seg >= 15 && samples.length < 26)
        samples.push({ seg: fa.seg, base: f(base), floors: ys });
    }

    // 斜面贴合精度：散热器最终姿态下，底面中心到斜面的法向距离
    const th = 0.8608;
    L.push(`帧数=${frames}  采样穿模点=${bad}`);
    L.push('最差: ' + JSON.stringify(worst));
    samples.forEach(s => L.push(`  seg${String(s.seg).padStart(2)} base=${s.base} floors=${JSON.stringify(s.floors)}`));
    return L.join('\n');
  });
  console.log(r);
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
