/* 三根气缸（Ø21 杆）的轴线 / 直径 / 下缘高度 —— 供蓝色支架开槽用 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox','--use-angle=d3d11','--enable-gpu'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 600 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const f = n => (typeof n === 'number' ? n.toFixed(4) : ' miss');
    const rc = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    for (const nm of ['工作台_工装32', '工作台_工装31', '工作台_工装33']) {
      const o = v.root.getObjectByName(nm);
      // 用 z 1.78（避开螺母区）扫顶面轮廓，抛物线拟合求顶点
      let best = { y: -1 }, pts = [];
      for (let x = -0.95; x <= -0.30; x += 0.0005) {
        rc.set(new THREE.Vector3(x, 2.30, 1.78), down);
        const h = rc.intersectObject(o, true);
        if (!h.length) continue;
        const y = h[0].point.y;
        if (y > best.y) best = { x, y };
        pts.push([x, y]);
      }
      // 顶面轮廓：取顶点左右各 0.010 范围内
      const near = pts.filter(p => Math.abs(p[0] - best.x) <= 0.0102);
      const xL = near.length ? near[0][0] : NaN, xR = near.length ? near[near.length - 1][0] : NaN;
      // 下缘：顶点 x 处向上射
      rc.set(new THREE.Vector3(best.x, 2.30, 1.78), down);
      const hs = rc.intersectObject(o, true);
      const bot = hs.length ? hs[hs.length - 1].point.y : null;
      L.push(nm + '  顶点 x ' + f(best.x) + ' y ' + f(best.y) +
        '  截面 x ' + f(xL) + '~' + f(xR) + ' (宽 ' + f(xR - xL) + ')' +
        '  底 ' + f(bot) + '  → 直径 ' + f(best.y - bot) + '  轴心 y ' + f((best.y + bot) / 2) +
        '  轴心 x ' + f((xL + xR) / 2));
    }
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})();
