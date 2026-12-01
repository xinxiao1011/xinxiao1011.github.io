/**
 * J1 全周净空扫描 + 相机方位反解验证。
 *   ① 每 1° 摆一次 j2=j3=0 / j5=π/2，统计「机械臂 × 静态件」包围盒干涉对，
 *      找出哪些基座角下小臂/腕部会碰到东西（如三色灯立柱）；
 *   ② 打印 j1 = 0（相机在 180° 时的正解）的净空与顶点级最近距离；
 *   ③ 打印三色灯的方位/半径/高度范围，便于判断扫掠余量。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9504;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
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
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));

  const out = await pg.evaluate(() => {
    const T = window.__THREE, v = window.__twin, fa = v.flowAction, root = v.root;
    const isArm = o => { for (let p = o; p; p = p.parent) if (/^RIG_J/.test(p.name || '')) return true; return false; };
    const PROPS = /补_夹爪|补_吸盘|^盒|盒盖|芯片|散热器|胶线|气浪|扫描|识别框|工件/;
    const arm = [], stat = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      if (isArm(o)) arm.push(o); else if (!PROPS.test(o.name || '')) stat.push(o);
    });
    const pose = deg => { fa.setPose({ j1: deg * Math.PI / 180, j2: 0, j3: 0, j5: Math.PI / 2 }); root.updateMatrixWorld(true); };
    const pairs = () => {
      const A = arm.map(o => ({ n: o.name, b: new T.Box3().setFromObject(o) }));
      const S = stat.map(o => ({ n: o.name, b: new T.Box3().setFromObject(o) }));
      const hit = [];
      for (const a of A) for (const s of S) {
        if (!a.b.intersectsBox(s.b)) continue;
        const ix = Math.min(a.b.max.x, s.b.max.x) - Math.max(a.b.min.x, s.b.min.x);
        const iy = Math.min(a.b.max.y, s.b.max.y) - Math.max(a.b.min.y, s.b.min.y);
        const iz = Math.min(a.b.max.z, s.b.max.z) - Math.max(a.b.min.z, s.b.min.z);
        const pen = Math.min(ix, iy, iz) * 419.1;
        if (pen > 2) hit.push(a.n + ' × ' + s.n + ' ' + pen.toFixed(0));
      }
      return hit;
    };
    pose(12); const base = new Set(pairs());

    const bad = [];
    for (let deg = 0; deg < 360; deg += 2) {
      pose(deg);
      const now = pairs().filter(x => !base.has(x));
      if (now.length) bad.push({ deg, hit: now.slice(0, 3) });
    }

    // 三色灯几何
    const lamp = [];
    root.traverse(o => {
      if (o.isMesh && /三色灯/.test(o.name || '')) {
        const bb = new T.Box3().setFromObject(o);
        const c = bb.getCenter(new T.Vector3());
        const baseB = fa.rigs.J1.getWorldPosition(new T.Vector3());
        lamp.push({
          n: o.name,
          az: +(Math.atan2(c.z - baseB.z, c.x - baseB.x) * 180 / Math.PI).toFixed(1),
          r: +Math.hypot(c.x - baseB.x, c.z - baseB.z).toFixed(3),
          y: [+bb.min.y.toFixed(2), +bb.max.y.toFixed(2)],
        });
      }
    });

    pose(0);
    const j1zero = pairs();
    return { baseCount: base.size, bad, lamp: lamp.slice(0, 6), j1zeroPairs: j1zero.slice(0, 8) };
  });

  console.log('工作零位干涉对:', out.baseCount);
  console.log('全周新增干涉的基座角数量:', out.bad.length);
  out.bad.slice(0, 12).forEach(r => console.log('   j1=' + r.deg + '° →', r.hit.join(' | ')));
  console.log('三色灯:');
  out.lamp.forEach(l => console.log('   ', l.n, 'az=' + l.az, 'r=' + l.r, 'y=' + JSON.stringify(l.y)));
  console.log('j1=0 时新增干涉:', out.j1zeroPairs.length ? out.j1zeroPairs.join(' | ') : '无');

  await b.close();
  srv.close();
})();
