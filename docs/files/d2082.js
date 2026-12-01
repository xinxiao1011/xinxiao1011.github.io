const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const ROOT = __dirname;
const PORT = 8899;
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
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
    'Content-Length': stat.size
  });
  fs.createReadStream(file).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(PORT, r));
  console.log('server on', PORT);

  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    headless: 'new',
    args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox','--window-size=1600,1000']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 940, deviceScaleFactor: 1 });

  const logs = [];
  page.on('console', m => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  page.on('requestfailed', r => logs.push('[reqfail] ' + r.url() + ' :: ' + (r.failure() && r.failure().errorText)));
  page.on('response', r => {
    if (r.status() >= 400) logs.push('[http ' + r.status() + '] ' + r.url());
  });

  await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'networkidle2', timeout: 90000 });

  // 等待加载遮罩消失（最多 60s）
  let state = 'unknown';
  try {
    await page.waitForFunction(
      () => document.getElementById('overlay').classList.contains('done') ||
            document.getElementById('overlay').classList.contains('error'),
      { timeout: 60000 }
    );
    state = await page.evaluate(() => {
      const ov = document.getElementById('overlay');
      return ov.classList.contains('done') ? 'done' : 'error:' + document.getElementById('ov-steps').textContent.trim().slice(0, 200);
    });
  } catch (e) { state = 'timeout'; }

  await new Promise(r => setTimeout(r, 2500));

  const report = await page.evaluate(() => ({
    parts: (document.getElementById('hud-parts') || {}).textContent,
    tris: (document.getElementById('hud-tris') || {}).textContent,
    fps: (document.getElementById('hud-fps') || {}).textContent,
    treeLeaves: document.querySelectorAll('.leaf').length,
    joints: document.querySelectorAll('.joint').length,
    sensors: document.querySelectorAll('.sensor').length,
    logs: document.querySelectorAll('.log-row').length,
    loadTime: (document.getElementById('pf-time') || {}).textContent,
    canvas: (() => { const c = document.querySelector('#stage canvas'); return c ? c.width + 'x' + c.height : 'none'; })(),
    meshCount: window.__parts ? window.__parts.length : -1
  }));

  await page.screenshot({ path: path.join(ROOT, 'check_full.png') });

  // 点击模型中心，验证拾取
  const box = await page.evaluate(() => {
    const c = document.querySelector('#stage canvas').getBoundingClientRect();
    return { x: c.left + c.width / 2, y: c.top + c.height / 2 };
  });
  await page.mouse.click(box.x, box.y);
  await new Promise(r => setTimeout(r, 600));
  const pick = await page.evaluate(() => ({
    sel: document.getElementById('hud-sel').textContent,
    cardShown: document.getElementById('card-info').classList.contains('show')
  }));
  await page.screenshot({ path: path.join(ROOT, 'check_pick.png') });

  // ---- 动作动画验证 ----
  const animMeta = await page.evaluate(() => {
    const v = window.__twin;
    return { count: v && v.animations ? v.animations.length : 0, dur: v && v.animDuration ? +v.animDuration.toFixed(2) : 0 };
  });
  let animMove = null;
  try {
    await page.click('#btn-play');
    await new Promise(r => setTimeout(r, 1400));
    const a = await page.evaluate(() => { const o = window.__twin.root.getObjectByName('RIG_J2'); return o ? o.rotation.x : null; });
    await page.screenshot({ path: path.join(ROOT, 'check_anim1.png') });
    await new Promise(r => setTimeout(r, 1600));
    const b = await page.evaluate(() => { const o = window.__twin.root.getObjectByName('RIG_J2'); return o ? o.rotation.x : null; });
    await page.screenshot({ path: path.join(ROOT, 'check_anim2.png') });
    animMove = { a, b, delta: (a !== null && b !== null) ? +(b - a).toFixed(4) : null };
  } catch (e) { animMove = { error: e.message }; }

  console.log('=== ANIM ===', JSON.stringify(animMeta), JSON.stringify(animMove));
  console.log('=== STATE ===', state);
  console.log('=== REPORT ===', JSON.stringify(report));
  console.log('=== PICK ===', JSON.stringify(pick));
  console.log('=== LOGS ===');
  console.log(logs.slice(0, 40).join('\n'));

  await browser.close();
  server.close();
})();
