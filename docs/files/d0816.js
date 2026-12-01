// 流程七整轮快进：跑完七段，检查时长 / 段边界 / 终态 / 关键位移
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
  await new Promise(r => server.listen(9305, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });
  await pg.goto('http://127.0.0.1:9305/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const f = (n, d = 5) => (n == null ? 'null' : +n.toFixed(d));
    const mm = n => +(n * 1000).toFixed(2);

    fa.reset(); fa.trigger();
    let step = 0, guard = 0, lastStage = -1, lastSeg = -1;
    let prevLid = null, maxLidJump = 0, maxLidAt = '';
    const segEnter = {};
    const lidTrace = [];

    while (fa.active && guard++ < 20000) {
      const s = fa.state();
      if (s.stage === 6 && s.seg !== lastSeg) {
        segEnter[s.seg] = s.elapsed;
        lastSeg = s.seg;
        lidTrace.push(`seg${String(s.seg).padStart(2)} t=${f(s.elapsed, 2)} lid=(${f(fa.lid.position.x, 4)},${f(fa.lid.position.y, 4)},${f(fa.lid.position.z, 4)}) heldLid=${fa.heldLid} vac=(${f(fa.vac.position.x, 3)},${f(fa.vac.position.y, 3)},${f(fa.vac.position.z, 3)})`);
      }
      if (s.stage === 6) {
        const p = fa.lid.position;
        if (prevLid) {
          const d = Math.hypot(p.x - prevLid.x, p.y - prevLid.y, p.z - prevLid.z);
          if (d > maxLidJump) { maxLidJump = d; maxLidAt = `seg${s.seg}`; }
        }
        prevLid = { x: p.x, y: p.y, z: p.z };
      }
      lastStage = s.stage;
      fa.update(0.02);
      step++;
    }
    const st = fa.state();
    out.push(`跑完：active=${st.active} 用时=${f(st.elapsed, 2)}s（${step} 帧）cycles=${st.cycles}`);
    out.push(`全轮总时长 ${f(st.duration, 2)}s  stageCount=${st.stageCount}`);
    out.push('');
    out.push('=== 流程七逐段起点（stage 6）===');
    lidTrace.forEach(l => out.push('  ' + l));
    out.push('');
    const D = (a, b2) => f(segEnter[b2] - segEnter[a], 2);
    out.push(`流程七总时长 seg0→seg16 = ${f(segEnter[16] != null ? segEnter[16] : 0, 2)}（进入 seg16 的时刻）`);
    out.push(`单帧盖最大位移 ${mm(maxLidJump)} mm @ ${maxLidAt}`);
    out.push('');

    v.scene.updateMatrixWorld(true);
    const bb = o => { const x = new T.Box3().setFromObject(o); return x.isEmpty() ? '空' :
      `x[${f(x.min.x, 4)},${f(x.max.x, 4)}] y[${f(x.min.y, 4)},${f(x.max.y, 4)}] z[${f(x.min.z, 4)},${f(x.max.z, 4)}]`; };
    out.push('=== 终态 ===');
    out.push(`盒   ${bb(fa.box)}  pos(${f(fa.box.position.x, 4)},${f(fa.box.position.y, 4)},${f(fa.box.position.z, 4)})`);
    out.push(`盒盖 ${bb(fa.lid)}  pos(${f(fa.lid.position.x, 4)},${f(fa.lid.position.y, 4)},${f(fa.lid.position.z, 4)}) visible=${fa.lid.visible}`);
    out.push(`散热器 ${bb(fa.heat)} pos(${f(fa.heat.position.x, 4)},${f(fa.heat.position.y, 4)},${f(fa.heat.position.z, 4)})`);
    out.push(`芯片   ${bb(fa.chip)} pos(${f(fa.chip.position.x, 4)},${f(fa.chip.position.y, 4)},${f(fa.chip.position.z, 4)})`);
    out.push(`吸盘   ${bb(fa.vac)} pos(${f(fa.vac.position.x, 4)},${f(fa.vac.position.y, 4)},${f(fa.vac.position.z, 4)})`);
    out.push(`vacHeld=${fa.vacHeld} vacMounted=${fa.vacMounted} heldLid=${fa.heldLid} toolHeld=${fa.toolHeld} gripMounted=${fa.gripMounted}`);

    const lidB = new T.Box3().setFromObject(fa.lid);
    const boxB = new T.Box3().setFromObject(fa.box);
    out.push('');
    out.push(`盖底 ${f(lidB.min.y, 4)} − 盒口 ${f(boxB.max.y, 4)} = ${mm(lidB.min.y - boxB.max.y)} mm`);
    out.push(`盖 x 中心 ${f((lidB.min.x + lidB.max.x) / 2, 4)} vs 盒 x 中心 ${f((boxB.min.x + boxB.max.x) / 2, 4)}  差 ${mm((lidB.min.x + lidB.max.x) / 2 - (boxB.min.x + boxB.max.x) / 2)} mm`);
    out.push(`盖 z 中心 ${f((lidB.min.z + lidB.max.z) / 2, 4)} vs 盒 z 中心 ${f((boxB.min.z + boxB.max.z) / 2, 4)}  差 ${mm((lidB.min.z + lidB.max.z) / 2 - (boxB.min.z + boxB.max.z) / 2)} mm`);
    out.push(`盖 x 外廓 ${f(lidB.max.x - lidB.min.x, 4)} vs 盒 x 外廓 ${f(boxB.max.x - boxB.min.x, 4)}`);
    return out.join('\n');
  });
  console.log(L);
  if (errs.length) console.log('\n[错误]\n' + errs.slice(0, 10).join('\n'));
  await b.close(); server.close();
})();
