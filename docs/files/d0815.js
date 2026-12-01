// 流程六单跑验证：快进整轮，逐段采样 件/芯片/爪口/开合，校核 25 s 与 10 s 的严格性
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
  await new Promise(r => server.listen(9267, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });
  await pg.goto('http://127.0.0.1:9267/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const f = (n, d = 5) => (n == null ? 'null' : +n.toFixed(d));
    const mm = n => +(n * 1000).toFixed(2);

    fa.reset(); fa.trigger();
    let step = 0, guard = 0;
    let lastStage = -1, lastSeg = -1;
    let prevY = null, maxJump = 0, maxJumpAt = '';
    let segEnterElapsed = {};
    const rows = [];

    while (fa.active && guard++ < 12000) {
      const s = fa.state();
      if (s.stage === 5 && s.seg !== lastSeg) {
        // 段进入时刻（elapsed）
        segEnterElapsed[s.seg] = s.elapsed;
        lastSeg = s.seg;
        if (s.seg === 0) out.push(`进入流程六 elapsed=${f(s.elapsed, 2)}s 件底=${f(fa.heat.position.y)} 芯片底=${f(fa.chip.position.y)}`);
      }
      if (s.stage === 5) {
        const y = fa.heat.position.y;
        if (prevY != null) {
          const d = Math.abs(y - prevY);
          if (d > maxJump) { maxJump = d; maxJumpAt = `seg${s.seg}`; }
        }
        prevY = y;
      }
      lastStage = s.stage;
      fa.update(0.02);
      step++;
    }
    const st = fa.state();
    out.push(`跑完：active=${st.active} 用时=${f(st.elapsed, 2)}s（${step} 帧）  cycles=${st.cycles}`);
    out.push(`全轮总时长 ${f(st.duration, 2)}s  stageCount=${st.stageCount}`);
    out.push('');

    // 关键段时长（用 elapsed 差）
    const D = (a, b2) => f(segEnterElapsed[b2] - segEnterElapsed[a], 2);
    out.push(`加热段(seg11) 实际时长 ${f(segEnterElapsed[12] - segEnterElapsed[11], 2)} s`);
    out.push(`静置段(seg18) 实际时长 ${f(segEnterElapsed[19] - segEnterElapsed[18], 2)} s`);

    // 终态
    const G = fa.heat.position, C = fa.chip.position;
    out.push('');
    out.push(`终态 件底=(${f(G.x)}, ${f(G.y)}, ${f(G.z)})   芯片底=(${f(C.x)}, ${f(C.y)}, ${f(C.z)})`);
    out.push(`  期望 件底 y=2.02983（盒内底 2.02193 + 0.0079） / 芯片底 y=2.02193`);
    out.push(`夹具位置 tool=(${f(fa.tool.position.x)}, ${f(fa.tool.position.y)}, ${f(fa.tool.position.z)})  home=(${f(fa.toolHome.x)}, ${f(fa.toolHome.y)}, ${f(fa.toolHome.z)})`);
    out.push(`toolHeld=${fa.toolHeld} gripMounted=${fa.gripMounted} held6=${fa.held6}`);
    out.push(`最大单帧件位移 ${mm(maxJump)} mm（${maxJumpAt}，自由落盒段允许大位移）`);
    out.push('');
    out.push('段表：');
    return out;
  });

  console.log(L.join('\n'));
  if (errs.length) console.log('\nERR:\n' + errs.slice(0, 10).join('\n'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
