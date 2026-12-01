/* 第 110 轮：页面健康检查 —— 确认「界面能正常打开、模型加载完整、无 JS 报错」 */
const puppeteer = require('puppeteer-core');
const path = require('path');

const URL = process.argv[2] || 'http://127.0.0.1:8123/index.html';
const OUT = process.argv[3] || '_health110.png';
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    headless: 'new',
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--window-size=1600,1000'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 940, deviceScaleFactor: 1 });

  const errs = [];
  page.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });
  page.on('requestfailed', r => errs.push('[reqfail] ' + r.url() + ' :: ' + ((r.failure() || {}).errorText)));
  page.on('response', r => { if (r.status() >= 400) errs.push('[http ' + r.status() + '] ' + r.url()); });

  await page.goto(URL, { waitUntil: 'networkidle2', timeout: 90000 });

  let state = 'unknown';
  try {
    await page.waitForFunction(
      () => document.getElementById('overlay').classList.contains('done') ||
            document.getElementById('overlay').classList.contains('error'),
      { timeout: 90000 }
    );
    state = await page.evaluate(() => {
      const ov = document.getElementById('overlay');
      return ov.classList.contains('done') ? 'done'
        : 'error:' + document.getElementById('ov-steps').textContent.trim().slice(0, 300);
    });
  } catch (e) { state = 'timeout'; }

  await new Promise(r => setTimeout(r, 2500));

  const report = await page.evaluate(() => {
    const v = window.__twin;
    let tris = 0;
    if (v && v.meshes) v.meshes.forEach(m => {
      const g = m.geometry; if (g && g.attributes.position) tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    });
    return {
      parts: (document.getElementById('hud-parts') || {}).textContent,
      trisHud: (document.getElementById('hud-tris') || {}).textContent,
      fps: (document.getElementById('hud-fps') || {}).textContent,
      loadTime: (document.getElementById('pf-time') || {}).textContent,
      canvas: (() => { const c = document.querySelector('#stage canvas'); return c ? c.width + 'x' + c.height : 'none'; })(),
      partsGlobal: window.__parts ? window.__parts.length : -1,
      meshCount: v && v.meshes ? v.meshes.length : -1,
      trisCalc: Math.round(tris),
      treeLeaves: document.querySelectorAll('.leaf').length,
      joints: document.querySelectorAll('.joint').length,
      labels: document.querySelectorAll('.label,.part-label,.pin').length,
      hasPlaceTable: v && v.meshes ? v.meshes.some(m => (m.userData || {}).cn === '末端放置台') : false,
    };
  });

  await page.screenshot({ path: path.join(ROOT, OUT) });

  console.log('=== STATE ===', state);
  console.log('=== REPORT ===', JSON.stringify(report, null, 2));
  console.log('=== ERRORS ===', errs.length ? '\n' + errs.slice(0, 15).join('\n') : 'none');

  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
