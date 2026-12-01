const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  const out = await pg.evaluate(() => {
    const hits = [...document.querySelectorAll('.lb')].filter(e => e.textContent.includes('腕部'));
    return hits.map(e => ({ html: e.outerHTML.slice(0, 160), cls: e.className,
      rect: (r => [r.left, r.top, r.width, r.height].map(n => Math.round(n)))(e.getBoundingClientRect()),
      z: getComputedStyle(e).zIndex, op: getComputedStyle(e).opacity, tr: getComputedStyle(e).transform }));
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
