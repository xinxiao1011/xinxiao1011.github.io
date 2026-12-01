/**
 * 第 133b 轮：候选方位对照表（标准机位、关标签、同机位同取景）。
 *   A j1 = −51.55°  小臂 ⟂ 光轴（屏幕严格水平、整臂正对屏幕）
 *   B j1 = +90°     小臂沿 +X（与滑桥1/2 两块立板的板面同向，画面朝右下）
 *   C j1 = 180°     小臂沿 −Z（与成品桥1/斜槽同向，画面朝右上）
 *   D j1 = 0°       小臂沿 +Z（朝镜头方向，画面左下、缩短）
 * 每个候选都印出「小臂屏幕倾角 / 方向 / 屏幕长度」。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round133b');
const PORT = 9541;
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

const CAND = [
  ['A', -51.546, '小臂 ⟂ 光轴', '屏幕严格水平 · 整臂正对屏幕（当前）'],
  ['B', 90, '小臂沿 +X', '与滑桥1/2 两块立板的板面同向 · 画面朝右下'],
  ['C', 180, '小臂沿 −Z', '与成品桥1/斜槽同向 · 画面朝右上'],
  ['D', 0, '小臂沿 +Z', '朝镜头方向 · 画面朝左下、缩短'],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1400, height: 900, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));
  await pg.evaluate(() => {
    const v = window.__twin;
    v.toggleLabels(false);
    document.querySelectorAll('.hud, .panel, .toolbar, .rail, #hud, #side, header, footer').forEach(e => e.style.visibility = 'hidden');
    document.body.classList.add('shot-mode');
  });

  for (const [tag, j1, , ] of CAND) {
    const info = await pg.evaluate((j) => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction;
      const D = r => +(r * 180 / Math.PI).toFixed(2);
      fa.idleJ1 = j * Math.PI / 180; fa.prevPose = fa.idlePose; fa.setPose(fa.idlePose);
      v.root.updateMatrixWorld(true);
      const W = o => o.getWorldPosition(new T.Vector3());
      const px = p => { const q = p.clone().project(v.camera); return [(q.x + 1) / 2 * innerWidth, (1 - q.y) / 2 * innerHeight]; };
      const p3 = px(W(fa.rigs.J3)), p4 = px(W(fa.rigs.J4));
      const fx = p4[0] - p3[0], fy = p4[1] - p3[1];
      return { tilt: +D(Math.atan2(-fy, Math.abs(fx))).toFixed(1), dir: fx < 0 ? 'L' : 'R', len: +Math.hypot(fx, fy).toFixed(0) };
    }, j1);
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: path.join(OUT, `cand${tag}.png`), clip: { x: 380, y: 60, width: 700, height: 540 } });
    console.log(tag, JSON.stringify(info));
  }

  // 拼 2×2
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{margin:0;background:#0a1020;font-family:"Microsoft YaHei",system-ui;color:#dfe9f5}
    .g{display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:16px}
    .c{border:1px solid #24405f;border-radius:6px;overflow:hidden;background:#0d1526}
    .t{font-size:19px;font-weight:700;padding:7px 10px;color:#9fd7ff}
    .t i{font-style:normal;color:#e8f4ff}
    .t em{font-style:normal;color:#8aa0b8;font-size:15px;font-weight:400}
    img{display:block;width:700px}
  </style></head><body><div class="g">
    ${CAND.map(([t, j, dir, desc]) => `<div class="c"><div class="t"><i>${t}</i>　${dir}　<em>j1 = ${j}°　${desc}</em></div><img src="/tools/qa/_scratch/round133b/cand${t}.png"></div>`).join('')}
  </div></body></html>`;
  await pg.setViewport({ width: 1460, height: 1200, deviceScaleFactor: 1 });
  await pg.setContent(html, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 600));
  await pg.screenshot({ path: path.join(OUT, 'sheet133.png'), fullPage: true });
  await b.close(); srv.close();
  console.log('sheet ok');
})().catch(e => { console.error(e); process.exit(1); });
