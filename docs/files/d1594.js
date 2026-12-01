/* 抬升前后对比出图（第 123 轮）
 *   同机位、同姿态名，分别按「改动前（flowaction.js.bak123）」和「改动后」摆位出图，
 *   再把四张拼成一张对照图。
 * 用法：node tools/qa/render_lift_compare.js
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const PORT = 9419;
const OUT = path.join(__dirname, '_docs');
fs.mkdirSync(OUT, { recursive: true });

function parsePoses(file) {
  const src = fs.readFileSync(file, 'utf8');
  const out = {};
  const reBlock = /const (KF\d*) = \{([\s\S]*?)\n\};/g;
  let m;
  while ((m = reBlock.exec(src))) {
    const reLine = /^\s*(\w+):\s*\{\s*j1:\s*(-?[\d.]+),\s*j2:\s*(-?[\d.]+),\s*j3:\s*(-?[\d.]+),\s*j5:\s*(-?[\d.]+)\s*\}/gm;
    let n;
    while ((n = reLine.exec(m[2]))) {
      out[m[1] + '|' + n[1]] = { j1: +n[2], j2: +n[3], j3: +n[4], j5: +n[5] };
    }
  }
  return out;
}

const CASES = [
  { key: 'KF|toolAbove', label: '末端放置台上方（取放夹爪）' },
  { key: 'KF|srcAbove', label: '盒子台上方（搬运盒子）' },
];

(async () => {
  const now = parsePoses(path.join(ROOT, 'js/flowaction.js'));
  const old = parsePoses(path.join(ROOT, 'js/flowaction.js.bak123'));

  const server = http.createServer((q, s) => {
    let p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    fs.readFile(f, (e, d) => {
      if (e) { s.writeHead(404); return s.end('nf'); }
      s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      s.end(d);
    });
  });
  await new Promise(r => server.listen(PORT, r));

  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await browser.newPage();
  await pg.setViewport({ width: 1760, height: 1000, deviceScaleFactor: 1.2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  // 隐藏 HUD / 标签，只看机器人
  const files = [];
  for (const c of CASES) {
    for (const [tag, table] of [['old', old], ['new', now]]) {
      const pose = table[c.key];
      if (!pose) continue;
      await pg.evaluate((pose) => {
        const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
        fa.setPose(pose);
        v.root.updateMatrixWorld(true);
        // 机位：对准机械臂包围盒，从左前 45° 看过去（接近实拍视角）
        // 框住「机械臂 + 台面」：中心取臂盒，距离按整机尺寸放大，保证看得出台面基准
        const armBox = new THREE.Box3();
        fa.rigs.J2.traverse(o => { if (o.isMesh) armBox.expandByObject(o); });
        const sceneBox = new THREE.Box3().setFromObject(v.root);
        const c2 = armBox.getCenter(new THREE.Vector3());
        c2.y -= 0.55;
        const size = sceneBox.getSize(new THREE.Vector3()).length();
        const dist = size * 0.46;
        const dir = new THREE.Vector3(-0.78, 0.30, 0.55).normalize();
        v.controls.target.copy(c2);
        v.camera.position.copy(c2).addScaledVector(dir, dist);
        v.camera.lookAt(c2);
        v.controls.update();
        if (v.renderer) v.renderer.render(v.scene, v.camera);
      }, pose);
      await new Promise(r => setTimeout(r, 600));
      const f = path.join(OUT, `cmp_${tag}_${c.key.replace('|', '_')}.png`);
      const clip = await pg.evaluate(() => {
        const r = document.querySelector('.stage').getBoundingClientRect();
        return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
      });
      await pg.screenshot({ path: f, clip });
      files.push({ file: f, label: `${tag === 'old' ? '改动前' : '改动后'} · ${c.label}` });
    }
  }

  // 拼图
  const html = `<html><head><meta charset="utf-8"><style>
    body{margin:0;background:#0b1220;font:13px system-ui,'Microsoft YaHei';color:#9fd7ea}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px}
    figure{margin:0;background:#0e1727;border:1px solid #1d3550;border-radius:6px;overflow:hidden}
    figcaption{padding:6px 10px;font-size:12px;border-top:1px solid #1d3550;background:#0a1424}
    img{display:block;width:100%}
  </style></head><body><div class="grid">
  ${files.map(f => `<figure><img src="${path.basename(f.file)}"><figcaption>${f.label}</figcaption></figure>`).join('')}
  </div></body></html>`;
  fs.writeFileSync(path.join(OUT, '_cmp.html'), html, 'utf8');

  const pg2 = await browser.newPage();
  await pg2.setViewport({ width: 1520, height: 1480 });
  await pg2.goto('file:///' + path.join(OUT, '_cmp.html').replace(/\\/g, '/'), { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 400));
  await pg2.screenshot({ path: path.join(OUT, 'lift_compare.png'), fullPage: true });

  console.log('对比图：' + path.join(OUT, 'lift_compare.png'));
  await browser.close();
  server.close();
})().catch(e => { console.error('失败：' + e.message); process.exit(1); });
