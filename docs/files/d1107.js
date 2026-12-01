// 流程四前置探测：推料台 / 散热器(工装10) / 传送带 / 摄像头 / 校准斜台 的真实世界几何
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
  await new Promise(r => server.listen(9231, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9231/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, f = n => +n.toFixed(4);
    const all = [];
    v.scene.traverse(o => { if (o.isMesh || o.isGroup) all.push(o); });
    const byName = (nm) => all.filter(o => o.name === nm);
    const info = (o) => {
      if (!o) return null;
      o.updateWorldMatrix(true, false);
      const bb = new T.Box3().setFromObject(o);
      const sz = new T.Vector3(); bb.getSize(sz);
      const c = new T.Vector3(); bb.getCenter(c);
      let vis = true, p = o; while (p) { if (!p.visible) vis = false; p = p.parent; }
      let tris = 0; o.traverse(k => { if (k.isMesh && k.geometry) { const g = k.geometry; tris += g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0); } });
      return {
        name: o.name, type: o.type, visible: vis, tris: Math.round(tris),
        min: [f(bb.min.x), f(bb.min.y), f(bb.min.z)],
        max: [f(bb.max.x), f(bb.max.y), f(bb.max.z)],
        c: [f(c.x), f(c.y), f(c.z)],
        size: [f(sz.x), f(sz.y), f(sz.z)],
      };
    };
    const pick = (nm) => { const a = byName(nm); return a.length ? a.map(info) : null; };

    // 1) 名字里含 "10" 的所有件（找散热器 工装10）
    const n10 = all.filter(o => /工装1?0(\D|$)|工装10$|^工作台_工装10$/.test(o.name)).map(o => o.name);
    // 2) 推料台整组
    const push = ['工作台_工装13', '工作台_工装05', '工作台_工装130', '工作台_工装131', '工作台_工装132', '工作台_工装133'];
    // 3) 传送带 / 摄像头 / 校准斜台
    const others = ['工作台_台面04', '工作台_工装67', '工作台_工装105', '工作台_工装45', '工作台_工装06'];

    const res = { count10: n10.slice(0, 40) };
    res.push = {}; push.forEach(n => { res.push[n] = pick(n); });
    res.others = {}; others.forEach(n => { res.others[n] = pick(n); });

    // 4) 场景里所有名字含「工装」且包围盒中心 x>0.3 且 y>2.3 的件（推料台附近的散热器候选）
    const cand = [];
    all.forEach(o => {
      if (!o.isMesh) return;
      if (!/工装|散热|散热器/.test(o.name)) return;
      const bb = new T.Box3().setFromObject(o);
      const c = new T.Vector3(); bb.getCenter(c);
      const sz = new T.Vector3(); bb.getSize(sz);
      if (sz.x < 0.4 && sz.y < 0.4 && sz.z < 0.4 && c.x > 0.2 && c.y > 2.0) {
        cand.push({ name: o.name, c: [f(c.x), f(c.y), f(c.z)], size: [f(sz.x), f(sz.y), f(sz.z)], tris: o.geometry.index ? o.geometry.index.count / 3 : 0 });
      }
    });
    res.smallNearPush = cand.slice(0, 40);
    res.belt = { zStart: v.belt ? v.belt.zStart : null, zEnd: v.belt ? v.belt.zEnd : null, groups: v.belt ? v.belt.groups.length : 0 };
    res.viewerKeys = Object.keys(v).filter(k => /stage|chip|lid|belt|valve|flow/i.test(k));
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
