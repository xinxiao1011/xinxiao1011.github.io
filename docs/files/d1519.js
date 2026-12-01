/* 第 163 轮 l：精确输出空行坑位世界坐标 + 现有芯片精确尺寸 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const THREE = window.__THREE;
    const out = {};
    // 现有芯片精确 world bbox + 中心
    out.chips = {};
    for (const n of ['工作台_工装75','工作台_工装76','工作台_工装77']) {
      const o = v.scene.getObjectByName(n);
      const bb = new THREE.Box3().setFromObject(o);
      const c = bb.getCenter(new THREE.Vector3());
      out.chips[n] = { min: bb.min.toArray().map(x=>+x.toFixed(6)), max: bb.max.toArray().map(x=>+x.toFixed(6)), center: c.toArray().map(x=>+x.toFixed(6)) };
    }
    // 芯片台 bbox
    const stage = v.scene.getObjectByName('工作台_工装02');
    const sb = new THREE.Box3().setFromObject(stage);
    out.stage = { min: sb.min.toArray().map(x=>+x.toFixed(4)), max: sb.max.toArray().map(x=>+x.toFixed(4)) };
    // 缩放常量
    out.S = 2.386016545956327e-3;
    // 空行坑位 local 坐标 → world（用 matrixWorld 变换）
    const mw = stage.matrixWorld;
    const local2world = (lx, ly, lz) => {
      const vv = new THREE.Vector3(lx, ly, lz).applyMatrix4(mw);
      return vv.toArray().map(x=>+x.toFixed(6));
    };
    out.emptySlots = [
      { name:'空行_列1', local:[0.5985, 1.005, 0.2711], world: local2world(0.5985, 1.005, 0.2711) },
      { name:'空行_列2', local:[0.6785, 1.005, 0.2711], world: local2world(0.6785, 1.005, 0.2711) },
      { name:'空行_列3', local:[0.7585, 1.005, 0.2711], world: local2world(0.7585, 1.005, 0.2711) },
    ];
    return out;
  });
  console.log(JSON.stringify(info, null, 2));
  await b.close();
})();
