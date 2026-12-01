const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9293, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9293/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(700);
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, L = [];
    const f = n => +n.toFixed(3);
    v.scene.updateMatrixWorld(true);
    // 1) 场景直接子节点 bbox（跳过合批与 root 之外的大件）
    const rows = [];
    for (const o of v.scene.children) {
      if (!o.visible) continue;
      if (o.type === 'AmbientLight' || o.type === 'DirectionalLight' || o.isLight) continue;
      const bb = new T.Box3().setFromObject(o);
      if (!isFinite(bb.min.y)) continue;
      rows.push({ n: o.name || o.type, y0: f(bb.min.y), y1: f(bb.max.y), x0: f(bb.min.x), x1: f(bb.max.x), z0: f(bb.min.z), z1: f(bb.max.z) });
    }
    rows.sort((a, b2) => b2.y1 - a.y1);
    L.push('=== 场景直接子节点（按最高排序，前 14）===');
    for (const r of rows.slice(0, 14)) L.push(`${r.n.padEnd(22)} y ${r.y0}~${r.y1}  x ${r.x0}~${r.x1}  z ${r.z0}~${r.z1}`);

    // 2) 名字含摄像头/相机/支架/龙门/横梁的网格
    L.push('\n=== 摄像头/支架类 ===');
    const seen = new Set();
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      const nm = (o.name || '') + '|' + (o.userData.cn || '');
      if (!/摄像|相机|camera|Camera|支架|龙门|横梁|型材|立柱/.test(nm)) return;
      const bb = new T.Box3().setFromObject(o);
      const key = nm + Math.round(bb.max.y * 1000);
      if (seen.has(key)) return; seen.add(key);
      L.push(`${nm.padEnd(30)} y ${f(bb.min.y)}~${f(bb.max.y)}  x ${f(bb.min.x)}~${f(bb.max.x)}  z ${f(bb.min.z)}~${f(bb.max.z)}`);
    });

    // 3) 搬运路径插值：vlvAbove(-0.684,2.2883,0.867) → glueUp(0.533,2.1102,-0.122) 上方竖直柱最高障碍
    L.push('\n=== 直线路径上方 3.2m 内最高命中 ===');
    const rc = new T.Raycaster();
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      const x = -0.684 + (0.533 + 0.684) * t;
      const z = 0.867 + (-0.122 - 0.867) * t;
      rc.set(new T.Vector3(x, 3.35, z), new T.Vector3(0, -1, 0));
      const hits = rc.intersectObjects(v.scene.children, true).filter(h => {
        if (!h.object.isMesh) return false;
        let o = h.object; while (o) { if (!o.visible) return false; o = o.parent; }
        return true;
      });
      const h = hits[0];
      L.push(`t=${t.toFixed(1)} (x ${f(x)}, z ${f(z)})  →  ${h ? f(h.point.y) + '  ' + (h.object.userData.cn || h.object.name) : '空'}`);
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
