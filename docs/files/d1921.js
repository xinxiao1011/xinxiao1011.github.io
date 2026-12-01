const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('ERR>', e.message));
  await pg.goto('http://127.0.0.1:8123/tools/qa/stl_view.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__ready, { timeout: 180000 });
  const d = await pg.evaluate(() => {
    const out = {};
    // 找到我暴露的变量？没有全局引用，用 renderer 的反查：从 window 拿不到，改从 DOM 反查不行
    // 用 THREE 的全局不可用，只能读 window.__info 和 canvas
    const cv = document.querySelector('canvas');
    out.cw = cv.width; out.ch = cv.height; out.clientW = cv.clientWidth; out.clientH = cv.clientHeight;
    out.ctx = !!cv.getContext('webgl2');
    return out;
  });
  console.log(JSON.stringify(d));
  await b.close();
})();
