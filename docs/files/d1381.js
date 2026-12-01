/* 第 153 轮 · 成品桥三件（工装35/36/37）现状：几何属性、材质、世界位姿 + 近景图 */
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
  await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 2500));

  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const names = ['工作台_工装35', '工作台_工装36', '工作台_工装37'];
    const res = [];
    for (const n of names) {
      const o = v.scene.getObjectByName(n) || v.root.getObjectByName(n);
      if (!o) { res.push({ name: n, missing: true }); continue; }
      const b = new T.Box3().setFromObject(o);
      const s = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3());
      const p = new T.Vector3(), q = new T.Quaternion(), sc = new T.Vector3();
      o.matrixWorld.decompose(p, q, sc);
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      res.push({
        name: n, mesh: o.isMesh, visible: o.visible,
        parent: o.parent ? (o.parent.name || o.parent.type) : null,
        scaleWorld: sc.toArray().map(x => +x.toFixed(6)),
        attrs: Object.keys(o.geometry.attributes),
        verts: o.geometry.attributes.position.count,
        indexed: !!o.geometry.index,
        bbox: { min: b.min.toArray().map(x => +x.toFixed(3)), max: b.max.toArray().map(x => +x.toFixed(3)),
                size: s.toArray().map(x => +x.toFixed(3)), center: c.toArray().map(x => +x.toFixed(3)) },
        mat: m ? { name: m.name, color: '#' + m.color.getHexString(), rough: m.roughness, metal: m.metalness,
                   map: !!m.map, noBatch: !!o.userData.noBatch, cn: o.userData.cn || '' } : null,
      });
    }
    return res;
  });
  fs.writeFileSync(OUT + 'c_bridge_info.json', JSON.stringify(info, null, 1));
  console.log(JSON.stringify(info, null, 1));

  // 隐藏 UI，拍三件近景
  await pg.evaluate(() => {
    document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.lb-layer,.dock,.rail-tab').forEach(e => e.style.display = 'none');
    const s = document.getElementById('stage'); s.style.gridColumn = '1 / -1'; s.style.gridRow = '1 / -1';
    document.getElementById('app').style.gridTemplateColumns = '1fr';
    window.dispatchEvent(new Event('resize'));
  });
  const c = info[2] && info[2].bbox ? info[2].bbox.center : [0, 2, 0];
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
  // 三件并排沿 x（设备坐标），世界已转：围绕它们的中心给一个正对板面的视角
  await cam([c[0] + 1.6, c[1] + 0.25, c[2] + 1.5], c, 34, 'd_bridges');
  await cam([c[0] + 2.2, c[1] + 0.5, c[2] + 2.2], c, 30, 'd_bridges_iso');
  await b.close();
})();
