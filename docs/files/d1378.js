/* 第 152 轮 · 交付图：1366×768（与用户截图同尺寸档） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round152/';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1366, height: 768 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await sleep(2600);

  await pg.screenshot({ path: OUT + 'd0_closed.png' });
  const r = await pg.evaluate(() => {
    const g = s => { const b = document.querySelector(s).getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; };
    return { tabL: g('#rail-left'), tabR: g('#rail-right'), stage: g('#stage') };
  });
  console.log('rects:', JSON.stringify(r));

  // 把手特写（左侧）
  await pg.screenshot({ path: OUT + 'd1_tab_left.png', clip: { x: 0, y: 250, width: 100, height: 200 } });
  await pg.screenshot({ path: OUT + 'd1_tab_right.png', clip: { x: 1266, y: 250, width: 100, height: 200 } });

  await pg.click('#rail-left');
  await sleep(700);
  await pg.screenshot({ path: OUT + 'd2_left.png' });

  await pg.click('#rail-right');
  await sleep(760);
  await pg.screenshot({ path: OUT + 'd3_both.png' });

  const perf = await pg.evaluate(() => ({ calls: window.__twin.renderer.info.render.calls, tris: window.__twin.renderer.info.render.triangles }));
  console.log('perf:', JSON.stringify(perf));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
