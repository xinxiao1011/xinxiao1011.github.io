/**
 * 第 38 轮验收：实时订单 · 工艺流程
 * 用法：node orderqa.js [tag]
 * 检查：加载无报错 / 卡片渲染 / 工序随节拍推进 / 播放动画时同步 /
 *       当前工序工位标签高亮 / 快进自动完工换单 / 订单日志 / 标签零重叠
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '../..');
const TAG = process.argv[2] || 'oq';
const PORT = 9127;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png'
};
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('404'); return;
  }
  const stat = fs.statSync(file);
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Content-Length': stat.size });
  fs.createReadStream(file).pipe(res);
});
const shot = (pg, name) => pg.screenshot({ path: path.join(ROOT, '_checks', `${TAG}_${name}.png`) });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  await new Promise(r => server.listen(PORT, r));
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    headless: 'new',
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--window-size=1600,1000']
  });
  const pg = await browser.newPage();
  await pg.setViewport({ width: 1600, height: 940, deviceScaleFactor: 1 });

  const errs = [];
  pg.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  pg.on('requestfailed', r => { if (!r.url().includes('favicon')) errs.push('[reqfail] ' + r.url()); });

  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'networkidle2', timeout: 90000 });
  await pg.waitForFunction(
    () => document.getElementById('overlay').classList.contains('done') ||
          document.getElementById('overlay').classList.contains('error'),
    { timeout: 60000 });
  await sleep(1200);

  // ---- 1. 初始态：卡片 / 顶栏 / 7 步流程条 ----
  const init = await pg.evaluate(() => ({
    hasCard: !!document.querySelector('#order-card .ord-flow'),
    steps: document.querySelectorAll('.ord-step').length,
    nowStep: document.querySelector('.ord-step.is-now')?.getAttribute('data-i'),
    orderNo: document.getElementById('ord-no')?.textContent,
    model: document.getElementById('ord-model')?.textContent,
    count: document.getElementById('ord-count')?.textContent,
    pill: document.getElementById('order-pill-txt')?.textContent,
    queue: document.querySelectorAll('.ord-queue-row').length,
    src: document.getElementById('ord-src')?.textContent,
    flowLabels: [...document.querySelectorAll('.lb.is-flow')].map(e => e.dataset.tag),
    hasOrders: !!window.__orders,
    readFlow: window.__twin?.readFlow?.(),
  }));
  await shot(pg, '1_init');

  // ---- 2. 工序随节拍推进（墙钟，等 2.5s 应跨 1~2 段） ----
  const s1 = await pg.evaluate(() => ({
    step: document.querySelector('.ord-step.is-now')?.getAttribute('data-i'),
    takt: document.getElementById('ord-takt')?.textContent,
    t: window.__orders.t,
  }));
  await sleep(2600);
  const s2 = await pg.evaluate(() => ({
    step: document.querySelector('.ord-step.is-now')?.getAttribute('data-i'),
    takt: document.getElementById('ord-takt')?.textContent,
    t: window.__orders.t,
    flowLabels: [...document.querySelectorAll('.lb.is-flow')].map(e => e.dataset.tag),
  }));
  await shot(pg, '2_flow');

  // ---- 3. 播放动画：应显示「同步机械臂动画」，相位与 mixer 对齐 ----
  await pg.click('#btn-play');
  await sleep(1500);
  const play = await pg.evaluate(() => {
    const f = window.__twin.readFlow();
    const phase = (f.clock % f.duration) / f.duration;
    const ENDS = [0.121, 0.196, 0.246, 0.396, 0.546, 0.729, 1.0];
    let expected = ENDS.findIndex(e => phase < e);
    if (expected < 0) expected = 6;
    const step = Number(document.querySelector('.ord-step.is-now')?.getAttribute('data-i'));
    return {
      src: document.getElementById('ord-src')?.textContent,
      playing: window.__twin.animPlaying,
      flowClock: +f.clock.toFixed(2),
      phase: +phase.toFixed(3),
      expectedStep: expected,
      step,
      aligned: step === expected,
      pillSync: document.getElementById('order-pill')?.classList.contains('is-sync'),
    };
  });
  await shot(pg, '3_sync');
  await pg.click('#btn-play'); // 暂停
  await sleep(300);

  // ---- 4. 快进：应自动完工换单，队列补单，写入订单日志 ----
  await pg.evaluate(() => { window.__orders.timeScale = 60; });
  await sleep(1400); // 约 84s 生产节拍 -> 至少 1 单完工
  const fast = await pg.evaluate(() => ({
    orderNo: document.getElementById('ord-no')?.textContent,
    doneOrders: document.getElementById('ord-done-orders')?.textContent,
    units: document.getElementById('ord-units')?.textContent,
    yieldPct: document.getElementById('ord-yield')?.textContent,
    queue: document.querySelectorAll('.ord-queue-row').length,
    orderLogs: [...document.querySelectorAll('.log-row .msg')]
      .map(e => e.textContent).filter(t => /订单|工单|MES/.test(t)).slice(0, 6),
    flowLabels: [...document.querySelectorAll('.lb.is-flow')].map(e => e.dataset.tag),
  }));
  await pg.evaluate(() => { window.__orders.timeScale = 1; });
  await shot(pg, '4_finish');

  // ---- 5. 标签零重叠复核（含 is-flow 高亮后） ----
  const overlap = await pg.evaluate(() => {
    const els = [...document.querySelectorAll('.lb')].filter(e => e.offsetParent);
    const rs = els.map(e => { const r = e.getBoundingClientRect(); return { r, t: e.textContent.trim() }; });
    const bad = [];
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i].r, b = rs[j].r;
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 2 && oy > 2) bad.push(rs[i].t + ' × ' + rs[j].t);
    }
    return { visible: els.length, overlaps: bad };
  });

  console.log('=== 1 INIT ===', JSON.stringify(init));
  console.log('=== 2 FLOW ===', JSON.stringify(s1), '->', JSON.stringify(s2));
  console.log('=== 3 SYNC ===', JSON.stringify(play));
  console.log('=== 4 FINISH ===', JSON.stringify(fast));
  console.log('=== 5 LABELS ===', JSON.stringify(overlap));
  console.log('=== ERRORS ===', errs.length ? errs.join('\n') : '(none)');

  await browser.close();
  server.close();
})().catch(e => { console.error('FATAL', e); server.close(); process.exit(1); });
