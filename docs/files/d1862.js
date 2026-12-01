// 流程四终态近景（盖子台落位 / HMI 面板完成态 / 夹爪归位）
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9248, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9248/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1400);

  // 快进到流程四结束
  const st = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    if (fa.active) fa.stop();
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g < 30000) { fa.update(0.02); g++; }
    fa.active = false;
    v.scene.updateMatrixWorld(true);
    const wp = new T.Vector3(); fa.tool.getWorldPosition(wp);
    // 末端放置台位置
    const holder = v.meshes.find(m => m.name && m.name.indexOf('末端放置台') >= 0);
    let hv = null;
    if (holder) { const bb = new T.Box3().setFromObject(holder); hv = [bb.min.toArray().map(n => +n.toFixed(3)), bb.max.toArray().map(n => +n.toFixed(3))]; }
    const hb = new T.Box3().setFromObject(fa.heat);
    return {
      elapsed: +fa.elapsed.toFixed(2), active: fa.active,
      toolWorld: wp.toArray().map(n => +n.toFixed(3)),
      holderName: holder ? holder.name : null, holderBB: hv,
      heatBB: [hb.min.toArray().map(n => +n.toFixed(4)), hb.max.toArray().map(n => +n.toFixed(4))]
    };
  });
  console.log('终态 ' + JSON.stringify(st));

  // 夹爪归位：相机按夹爪世界坐标动态取景（往前上方看）
  const tw = st.toolWorld;
  const shots = [
    ['_f4_end_seat.png', [0.70, 2.26, 0.26], [0.525, 2.03, -0.12], 24],
    ['_f4_end_tool.png', [tw[0] + 0.62, tw[1] + 0.42, tw[2] + 0.66], [tw[0], tw[1] + 0.02, tw[2]], 26],
    ['_f4_end_tool2.png', [tw[0] - 0.50, tw[1] + 0.30, tw[2] + 0.52], [tw[0], tw[1] + 0.02, tw[2]], 28],
    ['_f4_end_panel.png', [2.55, 2.35, -0.75], [1.168, 2.056, -2.029], 30],
    ['_f4_end_wide.png', [2.35, 2.95, 1.75], [0.72, 2.02, 0.12], 30],
  ];
  for (const [n, cp, ct, fv] of shots) {
    await pg.evaluate((cp, ct, fv) => {
      const v = window.__twin, cam = v.camera;
      cam.fov = fv; cam.updateProjectionMatrix();
      cam.position.set(cp[0], cp[1], cp[2]);
      v.controls.minDistance = 0.01; v.controls.maxDistance = 300;
      v.controls.target.set(ct[0], ct[1], ct[2]); v.controls.update();
      cam.lookAt(ct[0], ct[1], ct[2]); cam.updateMatrixWorld(true);
    }, cp, ct, fv);
    await wait(450);
    await pg.screenshot({ path: ROOT + '/' + n });
    console.log('shot ' + n);
  }
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
