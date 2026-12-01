const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 2500));
  const sample = () => pg.evaluate(() => new Promise(res => {
    let n = 0, t0 = performance.now();
    const tick = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else res(Math.round(n / ((performance.now() - t0) / 1000))); };
    requestAnimationFrame(tick);
  }));
  const on = await sample();
  await pg.evaluate(() => { window.__twin.scene.children.forEach(o => { if (o.isDirectionalLight && o.color.getHex() === 0xffdfb8) o.intensity = 0; }); });
  await new Promise(r => setTimeout(r, 400));
  const off = await sample();
  console.log(JSON.stringify({ withFill: on, withoutFill: off }));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
