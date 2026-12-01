const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    const rows = v.labels.map(L => {
      const r = L.el.getBoundingClientRect();
      const stage = v.stage.getBoundingClientRect();
      const dot = L.dot.getBoundingClientRect();
      return { t: L.spec.text, x0: +(r.left - stage.left).toFixed(0), x1: +(r.right - stage.left).toFixed(0),
        y0: +(r.top - stage.top).toFixed(0), y1: +(r.bottom - stage.top).toFixed(0),
        dot: [+(dot.left - stage.left + dot.width / 2).toFixed(0), +(dot.top - stage.top + dot.height / 2).toFixed(0)], hidden: L.hidden };
    });
    const ov = [];
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i], c = rows[j];
      if (a.hidden || c.hidden) continue;
      const ix = Math.min(a.x1, c.x1) - Math.max(a.x0, c.x0);
      const iy = Math.min(a.y1, c.y1) - Math.max(a.y0, c.y0);
      if (ix > 2 && iy > 2) ov.push([a.t, c.t, ix, iy]);
    }
    return { rows, ov };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
