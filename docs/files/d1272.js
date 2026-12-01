/**
 * 第 135 轮取证：待机时法兰盘与腕部的「一条直线」是不是 180°，
 * 以及要让法兰盘「向下转 90°」、与腕部成直角，j5 该取多少。
 *
 * 关键几何（irb1200.js 头注释）：
 *   RIG_J4：原点在腕心（= J5 轴心），-Z 回指肘部，+Z 是法兰朝向
 *   RIG_J5：腕部俯仰，绕局部 X 转
 * 所以：
 *   fore   = J4 - J3 归一（小臂/腕部轴线，指向腕心）
 *   flange = J5 局部 +Z 的世界方向（法兰轴，指向工具外）
 *   待机「一条直线」= flange 与 fore 共线（夹角 0° 或 180°）
 *   「向下转 90°」  = flange 与 fore 的夹角变成 90°
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round135');
const PORT = 9545;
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
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 1000 });
  pg.on('console', m => { const t = m.text(); if (/error|Error/.test(t)) console.log('[page]', t); });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'networkidle0', timeout: 90000 });
  await pg.waitForFunction('window.__twin && window.__twin.flowAction && window.__twin.flowAction.rigs', { timeout: 90000 });
  await new Promise(r => setTimeout(r, 1200));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const D = r => +(r * 180 / Math.PI).toFixed(3);
    const W = o => o.getWorldPosition(new T.Vector3());
    const dirOf = (o, ax) => ax.clone().applyQuaternion(o.getWorldQuaternion(new T.Quaternion())).normalize();

    const readState = () => {
      const j3 = W(fa.rigs.J3), j4 = W(fa.rigs.J4), j6 = W(fa.rigs.J6);
      const fore = j4.clone().sub(j3).normalize();                    // 小臂 → 腕心
      const fl = dirOf(fa.rigs.J5, new T.Vector3(0, 0, 1));           // 法兰轴
      const back = fl.clone().negate();
      const cosF = fl.dot(fore);
      return {
        foreElev: D(Math.asin(fore.y)),
        foreAz: D(Math.atan2(fore.z, fore.x)),
        flangeElev: D(Math.asin(fl.y)),
        flangeAz: D(Math.atan2(fl.z, fl.x)),
        angleFwd: D(Math.acos(Math.max(-1, Math.min(1, cosF)))),      // 法兰轴 vs 小臂前向
        line180: D(Math.acos(Math.max(-1, Math.min(1, back.dot(fore))))),  // 法兰朝外 vs 小臂前向（180 = 一条直线）
        j5deg: D(2 * Math.asin(Math.max(-1, Math.min(1, fa.rigs.J5.quaternion.x)))),
        J6: [+j6.x.toFixed(4), +j6.y.toFixed(4), +j6.z.toFixed(4)],
      };
    };

    const rows = [];
    // 待机现态
    rows.push({ tag: 'idle_now(j5=5)', ...readState() });
    // 扫 j5
    const base = fa.idlePose;
    for (let d = 0; d <= 130; d += 2.5) {
      const p = { ...base, j5: d * Math.PI / 180 };
      fa.setPose(p);
      const s = readState();
      rows.push({ tag: `j5=${d}`, j5deg: d, ...s });
    }
    // 还原
    fa.setPose(base);
    return rows;
  });

  for (const r of out) console.log(JSON.stringify(r));
  fs.writeFileSync(path.join(OUT, 'sweep_j5.json'), JSON.stringify(out, null, 1));
  await b.close();
  srv.close();
})();
