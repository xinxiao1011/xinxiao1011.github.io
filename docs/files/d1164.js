/* 抬升高度勘查（第 123 轮）：把十条流程里每个关键帧姿态的腕高/工具尖高量出来。
 * 用法：node tools/qa/probe_lift.js
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const PORT = 9411;

function serve() {
  return http.createServer((q, s) => {
    let p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    fs.readFile(f, (e, d) => {
      if (e) { s.writeHead(404); return s.end('nf'); }
      s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      s.end(d);
    });
  });
}

/* 从源码里把 KF* 姿态表抠出来（每行一条 `名字: { j1: … }`） */
function parsePoses(src) {
  const out = [];
  const reBlock = /const (KF\d*) = \{([\s\S]*?)\n\};/g;
  let m;
  while ((m = reBlock.exec(src))) {
    const table = m[1];
    const body = m[2];
    const reLine = /^\s*(\w+):\s*\{\s*j1:\s*(-?[\d.]+),\s*j2:\s*(-?[\d.]+),\s*j3:\s*(-?[\d.]+),\s*j5:\s*(-?[\d.]+)\s*\}/gm;
    let n;
    while ((n = reLine.exec(body))) {
      out.push({ table, name: n[1], j1: +n[2], j2: +n[3], j3: +n[4], j5: +n[5] });
    }
  }
  return out;
}

(async () => {
  const src = fs.readFileSync(path.join(ROOT, 'js/flowaction.js'), 'utf8');
  const poses = parsePoses(src);
  console.log('姿态总数：' + poses.length);

  const server = serve();
  await new Promise(r => server.listen(PORT, r));
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await browser.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));

  const res = await pg.evaluate((poses) => {
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
    const V = p => new THREE.Vector3(p.x, p.y, p.z);
    const rows = [];
    // 0) 标定：J2→J3 实机 447.9 mm
    fa.setPose({ j1: 0, j2: 0, j3: 0, j5: Math.PI / 2 });
    const j2 = fa.rigs.J2.getWorldPosition(new THREE.Vector3());
    const j3 = fa.rigs.J3.getWorldPosition(new THREE.Vector3());
    const j6r = fa.rigs.J6.getWorldPosition(new THREE.Vector3());
    const d23 = j2.distanceTo(j3);
    const M2W = 0.4479 / d23;               // 1 世界单位 = ? 米
    const W2MM = M2W * 1000;

    for (const p of poses) {
      fa.setPose(p);
      const q = fa.rigs.J6.getWorldQuaternion(new THREE.Quaternion());
      const j6p = fa.rigs.J6.getWorldPosition(new THREE.Vector3());
      const down = new THREE.Vector3(0, -1, 0).applyQuaternion(q);
      const tip = j6p.clone().addScaledVector(down, 0.118);
      rows.push({
        table: p.table, name: p.name,
        j1: p.j1, j2: p.j2, j3: p.j3, j5: p.j5,
        j6y: +j6p.y.toFixed(4),
        tipy: +tip.y.toFixed(4),
        radial: +Math.hypot(j6p.x - j2.x, j6p.z - j2.z).toFixed(4),
        verticalTool: Math.abs(p.j5 + p.j2 + p.j3 - Math.PI / 2) < 0.02,
      });
    }
    return { M2W, W2MM, shoulder: { x: +j2.x.toFixed(4), y: +j2.y.toFixed(4), z: +j2.z.toFixed(4) }, d23, rows };
  }, poses);

  console.log(`标定：J2 肩点 (${res.shoulder.x}, ${res.shoulder.y}, ${res.shoulder.z})  J2→J3=${res.d23.toFixed(4)} 世界单位 = 447.9 mm`);
  console.log(`换算：1 世界单位 = ${res.M2W.toFixed(4)} m（${res.W2MM.toFixed(1)} mm）`);

  const TABLE_Y = 2.1202;
  const byTable = {};
  for (const r of res.rows) (byTable[r.table] = byTable[r.table] || []).push(r);
  for (const [t, arr] of Object.entries(byTable)) {
    console.log(`\n== ${t} ==`);
    for (const r of arr) {
      const above = (r.tipy - TABLE_Y) * res.W2MM;
      console.log(`  ${r.name.padEnd(14)} j2 ${r.j2.toFixed(3)} j3 ${r.j3.toFixed(3)}  J6y ${r.j6y.toFixed(3)}  尖 ${r.tipy.toFixed(3)}  `
        + `台面上 ${above.toFixed(0).padStart(4)} mm  r ${(r.radial * res.W2MM).toFixed(0).padStart(3)} mm  ${r.verticalTool ? '竖' : '斜'}`);
    }
  }

  fs.writeFileSync(path.join(__dirname, '_docs_lift.json'), JSON.stringify(res, null, 1), 'utf8');
  await browser.close();
  server.close();
})().catch(e => { console.error('失败：' + e.message); process.exit(1); });
