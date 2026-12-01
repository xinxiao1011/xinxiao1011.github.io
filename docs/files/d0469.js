// 验证订单看板：八个流程节点是否正确高亮、当前工序名是否对应 act.stage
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
  await new Promise(r => server.listen(9316, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 950 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9316/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  const read = () => pg.evaluate(() => {
    const q = s => document.querySelector(s);
    const steps = [...document.querySelectorAll('.ord-step')].map(e => ({
      n: e.querySelector('.ord-dot').textContent.trim(),
      s: e.querySelector('.ord-sname').textContent.trim(),
      done: e.classList.contains('is-done'),
      now: e.classList.contains('is-now'),
    }));
    return {
      seg: window.__twin.flowAction.state().seg,
      stage: window.__twin.flowAction.state().stage,
      dots: steps.length,
      nowIdx: steps.findIndex(x => x.now),
      doneCount: steps.filter(x => x.done).length,
      names: steps.map(x => x.s).join('|'),
      stepTxt: q('#ord-step') ? q('#ord-step').textContent.trim() : '',
      stTxt: q('#ord-stations') ? q('#ord-stations').textContent.trim() : '',
      liveTxt: q('#ord-live') ? q('#ord-live').textContent.trim() : '',
    };
  });

  console.log('待机(初始): ' + JSON.stringify(await read()));

  // 逐个跑到各流程的中间段
  const seekStage = (stage, segLocal) => pg.evaluate((st, sl) => {
    const fa = window.__twin.flowAction;
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 60000) {
      const s = fa.state();
      if (s.stage === st && s.seg >= sl) break;
      if (s.stage > st) break;
      fa.update(0.02);
    }
    // 用 paused 冻结：active 仍为 true，看板才走 action 分支（active=false 会退到待机态）
    fa.paused = true;
    return fa.state();
  }, stage, segLocal);

  for (const [st, sg] of [[0, 3], [3, 5], [6, 3], [7, 9]]) {
    await seekStage(st, sg);
    await wait(420);        // 等看板 100ms 定时器刷一次
    const r = await read();
    console.log(`stage=${st} seg=${sg} -> ` + JSON.stringify(r));
  }

  // 跑完第八段后松手，看掉回待机时的状态
  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.reset(); fa.trigger();
    let g = 0; while (fa.active && g++ < 60000) fa.update(0.02);
  });
  await wait(600);
  console.log('八段跑完: ' + JSON.stringify(await read()));

  // 复位
  await pg.evaluate(() => { window.__twin.flowAction.reset(); });
  await wait(600);
  console.log('复位后  : ' + JSON.stringify(await read()));

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
