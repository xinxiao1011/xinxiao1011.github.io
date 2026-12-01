/* 第 151 轮 · 掉头后核对：结构 / 朝向 / 四张机位 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round151/';
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 900 });
  const logs = [];
  pg.on('console', m => logs.push(m.type() + ': ' + m.text()));
  pg.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 3000));

  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const rig = v.deviceRig;
    const bb = o => { const b = new T.Box3().setFromObject(o), s = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3());
      return { size: s.toArray().map(n => +n.toFixed(2)), center: c.toArray().map(n => +n.toFixed(2)) }; };
    let meshInRig = 0, meshInScene = 0, outside = [];
    rig.traverse(x => { if (x.isMesh) meshInRig++; });
    v.scene.traverse(x => { if (x.isMesh) meshInScene++; });
    for (const o of v.scene.children) {
      if (o === rig) continue;
      let m = 0; o.traverse(x => { if (x.isMesh) m++; });
      if (m) outside.push({ name: o.name || '(anon)', meshes: m, size: bb(o).size });
    }
    const hp = v.scene.getObjectByName('HMI_PANEL');
    const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
    hp.matrixWorld.decompose(p, q, s);
    const nrm = new T.Vector3(0, 0, 1).applyQuaternion(q).normalize();
    return {
      rigChildren: rig.children.length, rigRotY: +rig.rotation.y.toFixed(4),
      meshInRig, meshInScene, outside: outside.slice(0, 12),
      deviceBox: bb(rig), hmiPos: p.toArray().map(n => +n.toFixed(3)), hmiNormal: nrm.toArray().map(n => +n.toFixed(3)),
      calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles,
    };
  });
  console.log(JSON.stringify(info, null, 1));

  await pg.screenshot({ path: OUT + 'b0_default.png' });
  await pg.evaluate(() => {
    document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.lb-layer').forEach(e => e.style.display = 'none');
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
      v.camera.fov = f; v.camera.near = 0.03; v.camera.far = 3000;
      v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
      v.camera.updateMatrixWorld(true);
    }, p, t, f);
    await new Promise(r => setTimeout(r, 700));
    await pg.screenshot({ path: OUT + name + '.png' });
  };
  await cam([0.2, 15.5, 0.2], [0, 0, 0], 42, 'b1_top');      // 俯视：看是否横着
  await cam([0.2, 2.1, 9.5], [0, 1.55, 0], 38, 'b2_gate');    // 站在大门内看：HMI 面
  await cam([5.2, 1.5, 6.2], [0, 1.4, 0], 40, 'b3_iso');      // 3/4
  await cam([-6.0, 2.2, 4.2], [0, 1.5, 0], 40, 'b4_left');    // 左前：橙端柜
  fs.writeFileSync(OUT + 'console_b.txt', logs.join('\n'));
  console.log('--- rig log ---');
  console.log(logs.filter(l => /整机掉头|ERROR|PAGEERROR/.test(l)).join('\n'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
