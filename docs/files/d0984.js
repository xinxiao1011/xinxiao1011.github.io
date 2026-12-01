// 在默认视角渲染里，用像素特征找「浅色横带上、紧接一条深色带」的位置 → 聚类 → 射线取名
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
  await new Promise(r => server.listen(9127, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9127/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  await pg.evaluate(() => { const v = window.__twin; v.setAutoRotate(false); if (v.toggleLabels) v.toggleLabels(false); });
  await pg.screenshot({ path: '_checks/pf.png' });

  const ff = path.join(ROOT, 'node_modules/ffmpeg-static/ffmpeg.exe');
  const raw = execFileSync(ff, ['-y', '-loglevel', 'error', '-i', '_checks/pf.png', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 });
  const g = (x, y) => { const i = (y * W + x) * 3; return (raw[i] + raw[i + 1] + raw[i + 2]) / 3; };

  // 1) 找亮度在 140~235 的横向连续带（长 >= 26px）
  const hits = [];
  for (let y = 4; y < H - 16; y++) {
    let run = 0;
    for (let x = 0; x < W; x++) {
      const v = g(x, y);
      if (v > 138 && v < 238) run++;
      else {
        if (run >= 26) {
          // 该带下方 4~14px 是否明显更暗（<78）
          const x0 = Math.max(0, x - run + 4), x1 = Math.min(W - 1, x - 4);
          let dark = 0, tot = 0;
          for (let yy = y + 4; yy <= y + 14; yy += 2) for (let xx = x0; xx <= x1; xx += 3) { tot++; if (g(xx, yy) < 80) dark++; }
          if (tot && dark / tot > 0.55) hits.push({ x: Math.round((x0 + x1) / 2), y, w: x1 - x0 });
        }
        run = 0;
      }
    }
  }
  // 2) 聚类（简单网格桶）
  const cell = 60, cl = new Map();
  for (const h of hits) {
    const k = Math.floor(h.x / cell) + ',' + Math.floor(h.y / cell);
    const c = cl.get(k) || { n: 0, x: 0, y: 0, w: 0 };
    c.n++; c.x += h.x; c.y += h.y; c.w = Math.max(c.w, h.w);
    cl.set(k, c);
  }
  const clusters = [...cl.values()].filter(c => c.n >= 3).map(c => ({ x: Math.round(c.x / c.n), y: Math.round(c.y / c.n), w: c.w, n: c.n })).sort((a, b) => b.n - a.n).slice(0, 14);

  // 3) 射线取名
  const named = await pg.evaluate(async (pts) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    const r = v.renderer.domElement.getBoundingClientRect();
    const out = [];
    for (const p of pts) {
      const ndc = new THREE.Vector2(((p.x - r.left) / r.width) * 2 - 1, -((p.y - r.top) / r.height) * 2 + 1);
      const rc = new THREE.Raycaster();
      rc.setFromCamera(ndc, v.camera);
      const hit = rc.intersectObjects(v.meshes, false)[0];
      out.push({ ...p, name: hit ? hit.object.name : '(空)', dist: hit ? +(hit.distance).toFixed(2) : null, hitY: hit ? +(hit.point.y).toFixed(3) : null });
    }
    return out;
  }, clusters);
  for (const n of named) console.log(String(n.n).padStart(3), 'px=' + n.x + ',' + n.y, 'w=' + n.w, '→', n.name, 'y=' + n.hitY, 'd=' + n.dist);
  await b.close(); server.close();
})();
