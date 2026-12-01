// 默认视角下找出「坐在台面上、屏幕很亮」的小零件：投影包围盒 + 采样渲染像素亮度
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), { execFileSync } = require('child_process');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const W = 1500, H = 1100;
(async () => {
  await new Promise(r => server.listen(9124, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9124/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  const data = await pg.evaluate((W, H) => {
    const v = window.__twin; v.setAutoRotate(false); if (v.toggleLabels) v.toggleLabels(false);
    v.renderer.render(v.scene, v.camera);
    const c = v.camera, r = v.renderer.domElement.getBoundingClientRect();
    const k = 1 / (v.normalizeScale || 1);
    const out = [];
    const pt = new (c.position.constructor)();
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      const mnW = [1e9, 1e9, 1e9], mxW = [-1e9, -1e9, -1e9];
      for (let i = 0; i < 8; i++) {
        pt.set((i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z).applyMatrix4(o.matrixWorld);
        mnW[0] = Math.min(mnW[0], pt.x); mnW[1] = Math.min(mnW[1], pt.y); mnW[2] = Math.min(mnW[2], pt.z);
        mxW[0] = Math.max(mxW[0], pt.x); mxW[1] = Math.max(mxW[1], pt.y); mxW[2] = Math.max(mxW[2], pt.z);
      }
      const y0 = mnW[1] * k, y1 = mxW[1] * k;
      const size = [mxW[0] - mnW[0], mxW[1] - mnW[1], mxW[2] - mnW[2]].map(x => x * k);
      if (y0 < 0.78 || y0 > 1.02) return;
      if (Math.max(...size) < 0.05 || Math.max(...size) > 0.30) return;
      // 投影 8 角
      let x0 = 1e9, y0s = 1e9, x1 = -1e9, y1s = -1e9, behind = 0;
      for (let i = 0; i < 8; i++) {
        pt.set((i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z).applyMatrix4(o.matrixWorld).project(c);
        if (pt.z > 1) behind++;
        const sx = r.left + (pt.x * 0.5 + 0.5) * r.width, sy = r.top + (-pt.y * 0.5 + 0.5) * r.height;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0s = Math.min(y0s, sy); y1s = Math.max(y1s, sy);
      }
      if (behind) return;
      const w = x1 - x0, h = y1s - y0s;
      if (w < 18 || w > 160 || h < 10) return;
      out.push({ n: o.name, mat: o.material && o.material.name, size: size.map(x => +x.toFixed(3)), rect: [x0, y0s, w, h].map(x => Math.round(x)) });
    });
    return out;
  }, W, H);
  await pg.screenshot({ path: '_checks/scan.png' });
  await b.close(); server.close();

  const ff = path.join(ROOT, 'node_modules/ffmpeg-static/ffmpeg.exe');
  const raw = execFileSync(ff, ['-y', '-loglevel', 'error', '-i', '_checks/scan.png', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 });
  const RW = 1500, RH = 1100;
  const bright = (x, y) => {
    if (x < 0 || y < 0 || x >= RW || y >= RH) return 0;
    const i = (y * RW + x) * 3; return (raw[i] + raw[i + 1] + raw[i + 2]) / 3;
  };
  const rows = data.map(o => {
    const [x, y, w, h] = o.rect;
    let s = 0, n = 0, mx = 0;
    for (let j = 0; j <= 6; j++) for (let i = 0; i <= 6; i++) {
      const px = Math.round(x + w * (i / 6) * 0.8 + w * 0.1), py = Math.round(y + h * (j / 6) * 0.8 + h * 0.1);
      const v = bright(px, py); s += v; n++; mx = Math.max(mx, v);
    }
    return { ...o, avg: Math.round(s / n), max: Math.round(mx) };
  }).sort((a, b) => b.avg - a.avg);
  for (const r of rows) console.log(String(r.avg).padStart(4), 'mat=' + (r.mat || '').padEnd(9), 'size=' + r.size.join('x').padEnd(20), 'rect=' + r.rect.join(','), r.n);
  console.log('候选', rows.length);
})();
