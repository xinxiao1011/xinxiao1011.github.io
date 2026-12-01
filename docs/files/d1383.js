/* 第 153 轮 · 成品桥配色后拍摄：多角度近景 + 默认页 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round153/';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  const logs = [];
  pg.on('console', m => { const t = m.text(); if (t.includes('成品桥') || t.includes('error')) logs.push(t); });
  pg.on('pageerror', e => logs.push('PAGEERR ' + e.message));
  await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 2500));

  await pg.screenshot({ path: OUT + 'e0_default.png' });

  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const rows = [];
    for (const n of ['工作台_工装35', '工作台_工装36', '工作台_工装37']) {
      const m = v.scene.getObjectByName(n);
      const bb = new T.Box3().setFromObject(m);
      const c = bb.getCenter(new T.Vector3());
      rows.push({ n, visible: m.visible, mat: m.material.name, color: '#' + m.material.color.getHexString(),
        center: c.toArray().map(x => +x.toFixed(3)),
        size: bb.getSize(new T.Vector3()).toArray().map(x => +x.toFixed(3)) });
    }
    return { rows, calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles };
  });
  console.log(JSON.stringify(info, null, 1));

  await pg.evaluate(() => {
    document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.lb-layer,.dock,.rail-tab').forEach(e => e.style.display = 'none');
    const s = document.getElementById('stage'); s.style.gridColumn = '1 / -1'; s.style.gridRow = '1 / -1';
    document.getElementById('app').style.gridTemplateColumns = '1fr';
    window.dispatchEvent(new Event('resize'));
  });
  const cam = async (p, t, f, name) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, T = window.__THREE;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.up.set(0, 1, 0);
      v.camera.position.set(p[0], p[1], p[2]);
      v.camera.fov = f; v.camera.near = 0.02; v.camera.far = 3000;
      v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
      v.camera.updateMatrixWorld(true);
    }, p, t, f);
    await new Promise(r => setTimeout(r, 700));
    await pg.screenshot({ path: OUT + name + '.png' });
  };
  const C = [-2.525, 1.855, -0.686];
  await cam([C[0], C[1] + 0.10, C[2] + 1.35], C, 32, 'e1_front');
  await cam([C[0] + 0.05, C[1] + 0.35, C[2] + 2.05], C, 30, 'e2_front_wide');
  await cam([C[0] + 0.95, C[1] + 0.45, C[2] + 1.45], C, 32, 'e3_iso');
  await cam([C[0] - 0.85, C[1] + 0.40, C[2] + 1.35], C, 32, 'e4_iso_left');
  await cam([C[0], C[1] + 0.25, C[2] - 1.35], C, 32, 'e5_back');
  await b.close();
})();
