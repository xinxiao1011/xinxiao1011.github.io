// 精确检测：流程四夹持时，两只爪头是否插进散热器本体（把爪头 8 个角点变换到件体局部判别）
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9260, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9260/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const f = (n, d = 4) => +n.toFixed(d);

    // 跑到流程四「夹住散热器」之后（seg 13，件已跟随爪口）
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 8000) {
      const s = fa.state();
      if (s.stage === 3 && s.seg === 13 && s.local > 0.3) break;
      fa.update(0.02);
    }
    const st = fa.state();
    out.push(`到位 stage=${st.stage} seg=${st.seg}  heldHeat=${fa.heldHeat}`);

    // 件体局部坐标系（无旋转，只有平移）
    const heatC = () => new T.Vector3(fa.heat.position.x, fa.heat.position.y + 0.02865, fa.heat.position.z);
    const HALF = new T.Vector3(0.04414, 0.02865, 0.04414);

    // 取爪头 mesh 的 8 个角（用 geometry.boundingBox 角点 × world）
    const tipCorners = (name) => {
      const o = v.root.getObjectByName(name);
      if (!o || !o.geometry) return [];
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, pts = [];
      const N = 5;                                  // 5×5×5 采样，比 8 个角点密得多
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) {
        pts.push(new T.Vector3(
          bb.min.x + (bb.max.x - bb.min.x) * i / (N - 1),
          bb.min.y + (bb.max.y - bb.min.y) * j / (N - 1),
          bb.min.z + (bb.max.z - bb.min.z) * k / (N - 1)).applyMatrix4(o.matrixWorld));
      }
      return pts;
    };

    const check = (gv) => {
      fa.setGrip(gv);
      fa.update(0);                                  // 让件跟随新的爪口
      v.scene.updateMatrixWorld(true);
      const C = heatC();
      let inside = 0, minPen = 0;
      for (const nm of ['补_夹爪_爪头-1', '补_夹爪_爪头1', '补_夹爪_指-1', '补_夹爪_指1']) {
        for (const p of tipCorners(nm)) {
          const d = new T.Vector3(Math.abs(p.x - C.x) - HALF.x, Math.abs(p.y - C.y) - HALF.y, Math.abs(p.z - C.z) - HALF.z);
          if (d.x < 0 && d.y < 0 && d.z < 0) {          // 角点在件体内部
            inside++;
            const pen = Math.min(-d.x, -d.y, -d.z);
            if (pen > minPen) minPen = pen;
          }
        }
      }
      const gp = fa.gripPoint();
      return { gv, inside, pen: f(minPen * 1000, 2), heatY: f(fa.heat.position.y), gpY: f(gp.y) };
    };

    for (const gv of [0, 0.05, 0.10, 0.15, 0.18, 0.25, 0.4, 0.6, 0.8, 1.0]) {
      const r = check(gv);
      out.push(`grip=${r.gv.toFixed(2)}  插进件体的角点数 ${String(r.inside).padStart(2)}  最深 ${r.pen} mm  件底 y=${r.heatY}  爪口 y=${r.gpY}`);
    }
    fa.setGrip(0);
    return out;
  });
  L.forEach(l => console.log(l));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})();
