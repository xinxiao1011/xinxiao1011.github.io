// 默认视角下，三格位中心的屏幕像素坐标（判断左右顺序）
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    const r = v.renderer.domElement.getBoundingClientRect();
    const toPx = (x, y, z) => {
      const p = new THREE.Vector3(x, y, z).project(v.camera);
      return [Math.round(r.left + (p.x + 1) / 2 * r.width), Math.round(r.top + (1 - p.y) / 2 * r.height)];
    };
    return {
      rect: [r.left, r.top, r.width, r.height].map(Math.round),
      cam: v.camera.position.toArray().map(x => +x.toFixed(3)),
      tgt: v.controls.target.toArray().map(x => +x.toFixed(3)),
      slots: [
        { name: '凸台142 (x=-0.08)', px: toPx(-0.0802, 2.19, -1.2356) },
        { name: '凸台143 (x=+0.11)', px: toPx(0.1107, 2.19, -1.2356) },
        { name: '空格   (x=+0.30)', px: toPx(0.3004, 2.19, -1.2356) },
      ],
    };
  });
  console.log(JSON.stringify(out, null, 1));
  await pg.screenshot({ path: 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/slots_default.png' });
  await b.close();
})();
