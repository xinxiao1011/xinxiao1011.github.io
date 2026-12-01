/* 第 159 轮 g：第二格盒子四向水平射线 —— 看清四周的白色竖板是谁、多高 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const c = new T.Vector3(1.2355, 2.115, 0.1107);   // 第二格盒子中部
    const dirs = { negX: [-1, 0, 0], posX: [1, 0, 0], negZ: [0, 0, -1], posZ: [0, 0, 1] };
    const rc = new T.Raycaster();
    const res = {};
    for (const [k, d] of Object.entries(dirs)) {
      rc.set(c, new T.Vector3(d[0], d[1], d[2]));
      const hs = rc.intersectObject(v.scene, true).filter(h => h.object.isMesh && h.object.visible).slice(0, 2);
      res[k] = hs.map(h => {
        const bb = new T.Box3().setFromObject(h.object);
        return { n: h.object.name || '(无名)', d: R(h.distance), col: h.object.material && h.object.material.color && '#' + h.object.material.color.getHexString(),
          pt: [R(h.point.x), R(h.point.y), R(h.point.z)], top: R(bb.max.y) };
      });
    }
    // 第二格盒子自身 bbox
    const s = v.scene.getObjectByName('补_盒台盒子_second_盒体');
    const bb = new T.Box3().setFromObject(s);
    return { box: [R(bb.min.x), R(bb.max.x), R(bb.min.y), R(bb.max.y), R(bb.min.z), R(bb.max.z)], res };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
