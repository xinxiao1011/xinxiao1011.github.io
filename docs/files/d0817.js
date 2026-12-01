// 流程八整轮快进：跑完八段，检查时长 / 段边界 / 盒与盖跟随 / 终态 / 单帧最大位移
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
  await new Promise(r => server.listen(9311, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });
  await pg.goto('http://127.0.0.1:9311/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const f = (n, d = 5) => (n == null ? 'null' : +n.toFixed(d));
    const mm = n => +(n * 1000).toFixed(2);

    fa.reset(); fa.trigger();
    let step = 0, guard = 0, lastSeg = -1;
    let prevBox = null, maxJump = 0, maxAt = '';
    const segEnter = {}, trace = [];

    while (fa.active && guard++ < 40000) {
      const s = fa.state();
      if (s.stage === 7 && s.seg !== lastSeg) {
        segEnter[s.seg] = s.elapsed;
        lastSeg = s.seg;
        trace.push(`seg${String(s.seg).padStart(2)} t=${f(s.elapsed, 2)} box=(${f(fa.box.position.x, 4)},${f(fa.box.position.y, 4)},${f(fa.box.position.z, 4)}) lid.y=${f(fa.lid.position.y, 4)} heldBox8=${fa.heldBox8} grip=${f(fa.toolGrip, 3)}`);
      }
      if (s.stage === 7) {
        const p = fa.box.position;
        if (prevBox) {
          const d = Math.hypot(p.x - prevBox.x, p.y - prevBox.y, p.z - prevBox.z);
          if (d > maxJump) { maxJump = d; maxAt = `seg${s.seg}`; }
        }
        prevBox = { x: p.x, y: p.y, z: p.z };
      }
      fa.update(0.02);
      step++;
    }
    const st = fa.state();
    out.push(`跑完：active=${st.active} 用时=${f(st.elapsed, 2)}s（${step} 帧）cycles=${st.cycles}`);
    out.push(`全轮总时长 ${f(st.duration, 2)}s  stageCount=${st.stageCount}`);
    out.push('');
    out.push('=== 流程八逐段起点（stage 7）===');
    trace.forEach(l => out.push('  ' + l));
    out.push('');
    out.push(`流程八总时长 = ${f(st.elapsed - segEnter[0], 2)} s（seg0 起点 → 全轮结束）`);
    out.push(`单帧盒最大位移 ${mm(maxJump)} mm @ ${maxAt}`);
    out.push('');

    v.scene.updateMatrixWorld(true);
    const bb = o => { const x = new T.Box3().setFromObject(o); return x.isEmpty() ? '空' :
      `x[${f(x.min.x, 4)},${f(x.max.x, 4)}] y[${f(x.min.y, 4)},${f(x.max.y, 4)}] z[${f(x.min.z, 4)},${f(x.max.z, 4)}]`; };
    out.push('=== 终态 ===');
    out.push(`盒   ${bb(fa.box)}  pos(${f(fa.box.position.x, 4)},${f(fa.box.position.y, 4)},${f(fa.box.position.z, 4)})`);
    out.push(`盒盖 ${bb(fa.lid)}  pos(${f(fa.lid.position.x, 4)},${f(fa.lid.position.y, 4)},${f(fa.lid.position.z, 4)}) visible=${fa.lid.visible}`);
    out.push(`散热器 ${bb(fa.heat)} pos(${f(fa.heat.position.x, 4)},${f(fa.heat.position.y, 4)},${f(fa.heat.position.z, 4)})`);
    out.push(`芯片   ${bb(fa.chip)} pos(${f(fa.chip.position.x, 4)},${f(fa.chip.position.y, 4)},${f(fa.chip.position.z, 4)})`);
    out.push(`toolHeld=${fa.toolHeld} gripMounted=${fa.gripMounted} heldBox8=${fa.heldBox8} heldLid=${fa.heldLid}`);
    out.push(`tool pos(${f(fa.tool.position.x, 4)},${f(fa.tool.position.y, 4)},${f(fa.tool.position.z, 4)})  toolHome(${f(fa.toolHome.x, 4)},${f(fa.toolHome.y, 4)},${f(fa.toolHome.z, 4)})`);

    const lidB = new T.Box3().setFromObject(fa.lid);
    const boxB = new T.Box3().setFromObject(fa.box);
    const heatB = new T.Box3().setFromObject(fa.heat);
    const chipB = new T.Box3().setFromObject(fa.chip);
    out.push('');
    out.push(`盒底 ${f(boxB.min.y, 5)} − 带面 2.0088 = ${mm(boxB.min.y - 2.0088)} mm`);
    out.push(`盖底 ${f(lidB.min.y, 5)} − 盒顶 ${f(boxB.max.y, 5)} = ${mm(lidB.min.y - boxB.max.y)} mm`);
    out.push(`盖心-盒心 x 差 ${mm((lidB.min.x + lidB.max.x) / 2 - (boxB.min.x + boxB.max.x) / 2)} mm  z 差 ${mm((lidB.min.z + lidB.max.z) / 2 - (boxB.min.z + boxB.max.z) / 2)} mm`);
    out.push(`散热器底 ${f(heatB.min.y, 5)}  盒内底 2.03003 → 差 ${mm(heatB.min.y - 2.03003)} mm`);
    out.push(`芯片底 ${f(chipB.min.y, 5)}  盒内底 2.02193 → 差 ${mm(chipB.min.y - 2.02193)} mm`);
    out.push(`散热器是否在盒内：盒 x[${f(boxB.min.x, 4)},${f(boxB.max.x, 4)}] vs 件 x[${f(heatB.min.x, 4)},${f(heatB.max.x, 4)}]`);
    return out.join('\n');
  });
  console.log(L);
  if (errs.length) console.log('\n[错误]\n' + errs.slice(0, 10).join('\n'));
  await b.close(); server.close();
})();
