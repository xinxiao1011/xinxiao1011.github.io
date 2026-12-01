/* 直接打 8137 上的预览服务，确认页面真的能起来（ready / 件数 / 报错 / 待机 ext） */
const puppeteer = require('puppeteer-core'), path = require('path'), os = require('os');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let b = null;
  try {
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 300000, userDataDir: path.join(os.tmpdir(), 'wb_live_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1440, height: 900 });
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
    await wait(1500);
    const st = await pg.evaluate(() => {
      const v = window.__twin, arm = v.unloadArm;
      return {
        meshes: v.meshes ? v.meshes.length : null,
        labels: v.labels ? v.labels.length : null,
        ext: arm ? +arm.endParts[0].position.x.toFixed(1) : null,
        rodVisible: !!(arm && arm.rodCarrier && arm.rodCarrier.visible),
        hasExt: !!(arm && arm.setExt),
      };
    });
    await pg.screenshot({ path: path.join('C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/_s116', 'live_ok.png') });
    console.log(JSON.stringify(st), 'errors=', errs.length ? errs : 'none');
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } }
})();
