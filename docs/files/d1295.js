/** 第 141 轮：视觉识别投影面板 —— 先量两路摄像头的真实位姿与四个扫描点 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9690;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d);
  });
});

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2500));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const f = (n) => +n.toFixed(4);
    const bb = (o) => { const b = new T.Box3().setFromObject(o); return { min: [f(b.min.x), f(b.min.y), f(b.min.z)], max: [f(b.max.x), f(b.max.y), f(b.max.z)] }; };
    const find = (n) => (v.root && v.root.getObjectByName(n)) || v.scene.getObjectByName(n);

    const c1 = find('工作台_工装67'), c2 = find('工作台_工装41');
    const dumpKids = (o) => {
      const arr = [];
      o.traverse(() => { });
      o.children.forEach(() => { });
      const list = [];
      o.traverse(x => { if (x.isMesh && x.geometry) list.push({ name: x.name, bb: bb(x), verts: (x.geometry.attributes.position || {}).count || 0 }); });
      return list;
    };

    const stage = v.stage.getBoundingClientRect();

    return {
      cam1: c1 ? { name: c1.name, bb: bb(c1), kids: dumpKids(c1).slice(0, 24) } : null,
      cam2: c2 ? { name: c2.name, bb: bb(c2), kids: dumpKids(c2).slice(0, 24) } : null,
      stage: { w: Math.round(stage.width), h: Math.round(stage.height), left: Math.round(stage.left) },
      canvas: { w: v.renderer.domElement.clientWidth, h: v.renderer.domElement.clientHeight, pr: v.renderer.getPixelRatio() }
    };
  });
  console.log(JSON.stringify(out, null, 1));

  /* 走到四个扫描点，记下目标位置 */
  const spots = [
    ['流程一 seg9 摄像头识别盒子', 0, 9],
    ['流程二 seg15 摄像头识别芯片', 1, 15],
    ['流程四 seg8 摄像头识别散热器', 3, 8],
    ['流程十 seg3 摄像头2 识别盒子', 9, 3],
  ];
  const res = await pg.evaluate(async (spots) => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const f = (n) => +n.toFixed(4);
    const P = (o) => [f(o.x), f(o.y), f(o.z)];
    fa.trigger();
    const out = [];
    let n = 0;
    while (n++ < 40000 && out.length < spots.length) {
      const st = fa.state() || {};
      const hit = spots.find(s => s[1] === fa.stage && s[2] === fa.seg);
      if (hit && (st.local || 0) > 0.5 && !out.some(o => o.tag === hit[0])) {
        const bbBox = new T.Box3().setFromObject(fa.box);
        out.push({
          tag: hit[0], stage: fa.stage, seg: fa.seg, local: f(st.local || 0),
          box: P(fa.box.position),
          boxBB: { min: P(bbBox.min), max: P(bbBox.max) },
          lid: fa.lid ? P(fa.lid.position) : null,
          chip: fa.chip ? P(fa.chip.position) : null,
          heat: fa.heat ? P(fa.heat.position) : null
        });
      }
      fa.update(1 / 60);
      if (!fa.active) break;
    }
    return out;
  }, spots);
  console.log(JSON.stringify(res, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
