// 流程五 单独快进测试：直接跳到 stage 4，观察压紧过程的关键数值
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
  await new Promise(r => server.listen(9251, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 800 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9251/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = n => +n.toFixed(5);

    /* —— 铺好「流程四跑完」的现场 —— */
    fa.reset();
    fa.takeChip();
    fa.chip.position.set(0.5330, 2.0100, -0.1220);
    fa.chip.visible = true;
    fa.setGlueProgress(4);
    fa.takeHeat();
    fa.heat.position.set(0.5330, 2.0202, -0.1220);
    fa.heat.rotation.set(0, 0, 0);
    fa.heat.visible = true;
    fa.setGripMounted(false);
    v.root.updateMatrixWorld(true);

    /* —— 从 stage 4 起跑 —— */
    fa.active = true; fa.stage = 4; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
    fa.prevPose = { j1: 0.2098, j2: -0.2738, j3: 0.6670, j5: 1.1776 };
    fa.prevGrip = 0;
    fa.bondPress = 0;

    const dt = 0.02;
    let lastSeg = -1, guard = 0;
    while (fa.active && guard++ < 5000) {
      const st = fa.state();
      if (st.seg !== lastSeg) {
        lastSeg = st.seg;
        L.push(`seg ${String(st.seg).padStart(2)} t=${f(st.elapsed)}s  ${st.stageName}  vacHeld=${fa.vacHeld} heatY=${f(fa.heat.position.y)} k=${f(fa.bondPress)}`);
      }
      fa.update(dt);
    }
    v.scene.updateMatrixWorld(true);
    const hbb = new T.Box3().setFromObject(fa.heatSink);
    const cbb = new T.Box3().setFromObject(fa.chip);
    L.push('---');
    L.push(`结束 active=${fa.active} elapsed=${f(fa.elapsed)} cycles=${fa.cycleCount}`);
    L.push(`散热器 bb y ${f(hbb.min.y)} ~ ${f(hbb.max.y)}  x ${f(hbb.min.x)}~${f(hbb.max.x)} z ${f(hbb.min.z)}~${f(hbb.max.z)}`);
    L.push(`芯片(含胶) bb y ${f(cbb.min.y)} ~ ${f(cbb.max.y)}`);
    L.push(`胶线 scale=(${f(fa.glue.scale.x)},${f(fa.glue.scale.y)},${f(fa.glue.scale.z)}) posY=${f(fa.glue.position.y)}`);
    L.push(`吸盘 vacHeld=${fa.vacHeld} pos=(${f(fa.vac.position.x)},${f(fa.vac.position.y)},${f(fa.vac.position.z)})`);
    L.push(`bondFX.visible=${fa.bondFX.visible}`);
    L.push(`heat.parent=${fa.heatSink.parent && fa.heatSink.parent.name} heat.pos=(${f(fa.heat.position.x)},${f(fa.heat.position.y)},${f(fa.heat.position.z)}) heat.visible=${fa.heat.visible}`);
    L.push(`hmi=${window.__twin.lastHmi || ''}`);
    return L;
  });

  out.forEach(l => console.log(l));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})();
