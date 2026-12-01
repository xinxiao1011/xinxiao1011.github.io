/**
 * 第 133 轮：定机位。
 * 用户给的截图里，机械臂小臂在画面上是「长、朝左、几乎水平」——这在标准机位下不可能出现
 * （标准机位下小臂正对镜头，只剩 54 px 的短桩）。所以要先把**用户截图的相机方位**解出来。
 * 办法：用场景里几个固定参照物（三色灯柱底、HMI 控制台、工装台）与机械臂底座之间的
 * 屏幕向量，扫方位角找最匹配的那一个。参照物是死的，向量方向只随相机方位转。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9532;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream',
};
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const D = r => +(r * 180 / Math.PI).toFixed(2);
    const W = o => o.getWorldPosition(new T.Vector3());
    const cam = v.camera, W0 = window.innerWidth, H0 = window.innerHeight;
    const toPx = p => { const q = p.clone().project(cam); return [(q.x + 1) / 2 * W0, (1 - q.y) / 2 * H0]; };

    // 找参照物：三色灯 / HMI / 工装（取包围盒中心）
    const found = {};
    const want = ['三色灯', 'HMI', '工装15', '工装09', '阀岛', '触屏'];
    v.root.traverse(o => {
      if (!o.name) return;
      for (const k of want) {
        if (found[k]) continue;
        if (o.name.includes(k) && (o.isMesh || o.isGroup)) {
          const bb = new T.Box3().setFromObject(o);
          if (bb.isEmpty()) continue;
          found[k] = { name: o.name, c: bb.getCenter(new T.Vector3()).toArray().map(n => +n.toFixed(3)) };
        }
      }
    });

    const base = W(fa.rigs.J1);
    const tgt = v.controls.target.clone();
    const dist = cam.position.distanceTo(tgt);
    const elev = Math.asin((cam.position.y - tgt.y) / dist);

    const out = [];
    for (let A = -180; A <= 180; A += 10) {
      const a = A * Math.PI / 180;
      cam.position.set(tgt.x + dist * Math.cos(a) * Math.cos(elev), tgt.y + dist * Math.sin(elev), tgt.z + dist * Math.sin(a) * Math.cos(elev));
      cam.lookAt(tgt);
      cam.updateMatrixWorld(true);
      const pb = toPx(base);
      const row = { A };
      for (const [k, o] of Object.entries(found)) {
        const p = toPx(new T.Vector3(o.c[0], o.c[1], o.c[2]));
        row[k] = { dx: +(p[0] - pb[0]).toFixed(0), dy: +(p[1] - pb[1]).toFixed(0), ang: D(Math.atan2(-(p[1] - pb[1]), p[0] - pb[0])), len: +Math.hypot(p[0] - pb[0], p[1] - pb[1]).toFixed(0) };
      }
      out.push(row);
    }
    return { base: base.toArray().map(n => +n.toFixed(3)), tgt: tgt.toArray().map(n => +n.toFixed(3)), elev: D(elev), dist: +dist.toFixed(2), found, out };
  });

  console.log(JSON.stringify({ base: res.base, tgt: res.tgt, elev: res.elev, dist: res.dist, found: res.found }, null, 1));
  console.log('A\t三色灯(dx,dy,ang,len)\t\tHMI(dx,dy,ang,len)');
  for (const r of res.out) {
    const f = r['三色灯'], h = r['HMI'];
    console.log(`${r.A}\t${f ? [f.dx, f.dy, f.ang, f.len].join(',') : '-'}\t${h ? [h.dx, h.dy, h.ang, h.len].join(',') : '-'}`);
  }
  await b.close();
  srv.close();
})().catch(e => { console.error(e); process.exit(1); });
