/* 对比：传感器可见 / 隐藏 的帧率 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 920 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2000));
  const probe = async () => pg.evaluate(() => new Promise(res => {
    let n = 0; const t0 = performance.now();
    const tick = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(tick); else res(Math.round(n / ((performance.now() - t0) / 1000))); };
    requestAnimationFrame(tick);
  }));
  const a = await probe();
  await pg.evaluate(() => { window.__twin.irSensors.forEach(s => s.group.visible = false); });
  await new Promise(r => setTimeout(r, 500));
  const c = await probe();
  await pg.evaluate(() => { window.__twin.irSensors.forEach(s => s.group.visible = true); });
  await new Promise(r => setTimeout(r, 500));
  const d = await probe();
  console.log('可见', a, 'fps / 隐藏', c, 'fps / 再可见', d, 'fps');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
