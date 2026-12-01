// 通用：给指定零件上红/绿/蓝... 并截图，用于认件
// node highlight.js  out.png  "cam:[tx,ty,tz,dist,az,el]"  name1 name2 ...
// 坐标一律用“模型原始单位 / 相机世界坐标”见下
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const OUT = process.argv[2] || '_checks/hl.png';
const CAM = process.argv[3] && process.argv[3].startsWith('cam:') ? JSON.parse(process.argv[3].slice(4)) : null;
const NAMES = process.argv.slice(CAM ? 4 : 3);
const W = parseInt(process.env.W || '1200'), H = parseInt(process.env.H || '900');
(async () => {
  await new Promise(r => server.listen(9103, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9103/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  await pg.evaluate((f, d, az, el) => { window.__focus = f; window.__dist = d; window.__az = az; window.__el = el; },
    process.env.FOCUS || '', parseFloat(process.env.DIST || '0.9'), parseFloat(process.env.AZ || '35'), parseFloat(process.env.EL || '18'));
  const rep = await pg.evaluate((NAMES, CAM, W, H) => {
    const v = window.__twin;
    v.setAutoRotate(false);
    if (v.setPlaying) v.setPlaying(false);
    const COLORS = [0xff3b30, 0x34c759, 0x0a84ff, 0xffd60a, 0xff2d95, 0x00e5ff, 0xff9500];
    const log = [];
    let i = 0;
    const byName = new Map();
    v.root.traverse(o => { if (o.isMesh) byName.set(o.name, o); });
    for (const n of NAMES) {
      let m = byName.get(n);
      if (!m) { log.push('MISS ' + n); continue; }
      // 合批网格里的原件可能已被隐藏，这里直接改原件的材质并强制 visible
      m.visible = true;
      const mat = m.material.clone();
      const col = COLORS[i % COLORS.length];
      if (mat.color) mat.color.setHex(col);
      if (mat.emissive) { mat.emissive.setHex(col); mat.emissiveIntensity = 0.6; }
      mat.transparent = false; mat.opacity = 1; mat.depthWrite = true;
      mat.map = null; mat.vertexColors = false;
      m.material = mat;
      m.castShadow = false; m.receiveShadow = false;
      m.renderOrder = 5;
      log.push('HIT ' + n);
      i++;
    }
    if (CAM) {
      v.camera.position.set(CAM[0], CAM[1], CAM[2]);
      v.controls.target.set(CAM[3], CAM[4], CAM[5]);
      v.camera.updateProjectionMatrix(); v.controls.update();
    }
    if (window.__focus && byName.get(window.__focus)) {
      const m = byName.get(window.__focus);
      const bb = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox);
      const e = m.matrixWorld.elements;
      const mid = [(bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2];
      const C = [
        e[0] * mid[0] + e[4] * mid[1] + e[8] * mid[2] + e[12],
        e[1] * mid[0] + e[5] * mid[1] + e[9] * mid[2] + e[13],
        e[2] * mid[0] + e[6] * mid[1] + e[10] * mid[2] + e[14]
      ];
      const D = window.__dist || 0.9, az = (window.__az || 35) * Math.PI / 180, el = (window.__el || 18) * Math.PI / 180;
      v.camera.position.set(C[0] + D * Math.cos(el) * Math.sin(az), C[1] + D * Math.sin(el), C[2] + D * Math.cos(el) * Math.cos(az));
      v.controls.target.set(C[0], C[1], C[2]);
      v.camera.updateProjectionMatrix(); v.controls.update();
    }
    return log;
  }, NAMES, CAM, W, H);
  console.log(rep.join('\n'));
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: path.join(ROOT, OUT) });
  await b.close(); server.close();
})();
