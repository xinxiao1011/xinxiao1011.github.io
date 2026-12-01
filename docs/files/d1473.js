/* 第 159 轮 l：开挖工装03套壳后 —— 日志/面数/四面环视 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round159';
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 880 });
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  pg.on('console', m => { const t = m.text(); if (t.includes('开挖') || t.includes('盒子配色')) console.log('LOG ' + t); });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1600));
  const chk = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const o = v.scene.getObjectByName('工作台_工装03');
    const tri = o.geometry.index ? o.geometry.index.count / 3 : 0;
    const bb = new T.Box3().setFromObject(o);
    // 盒子四周是否还有 工装03 面紧贴（水平射线）
    const c = new T.Vector3(1.2355, 2.115, 0.1107);
    const rc = new T.Raycaster();
    const dirs = { negX: [-1, 0, 0], posX: [1, 0, 0], negZ: [0, 0, -1], posZ: [0, 0, 1] };
    const res = {};
    for (const [k, d] of Object.entries(dirs)) {
      rc.set(c, new T.Vector3(d[0], d[1], d[2]));
      const h = rc.intersectObject(v.scene, true).filter(x => x.object.isMesh && x.object.visible)[0];
      res[k] = h ? { n: h.object.name || '(无名)', d: R(h.distance) } : null;
    }
    return { tri: Math.round(tri), bb: [R(bb.min.x), R(bb.max.x), R(bb.min.y), R(bb.max.y), R(bb.min.z), R(bb.max.z)], res,
      caps: (v.cellCaps || []).map(c2 => [R(c2.position.x), R(c2.position.z), R(c2.position.y)]) };
  });
  console.log('CHK ' + JSON.stringify(chk, null, 1));
  const shoot = async (pos, tgt, fov, name) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: DIR + '/' + name + '.png' });
  };
  const C = [1.235, 2.10, 0.10];
  await shoot([0.88, 2.30, 0.62], C, 30, 'l1_user_angle');
  await shoot([1.62, 2.42, 0.72], C, 32, 'l2_iso');
  await shoot([1.235, 2.95, 0.12], C, 30, 'l3_top');
  await shoot([1.05, 2.22, -0.44], C, 32, 'l4_back');
  await shoot([1.45, 2.35, 0.30], C, 30, 'l5_side');
  console.log('PAGEERR ' + JSON.stringify(errs));
  await b.close();
})();
