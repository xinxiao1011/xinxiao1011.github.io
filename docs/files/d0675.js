/* 第 171 轮：扣盖终态几何精测（顶点级）+ 长焦正视图 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round171/geo/';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1100, height: 900 });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));

  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1500);

  const info = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    v.toggleLabels(false);
    const orig = fa.update.bind(fa);
    window.__step = d => orig(d);
    fa.update = () => {};
    fa.trigger();
    let n = 0;
    while (n < 40000) { window.__step(0.0333); n++; if (fa.stage === 6 && fa.seg >= 12) break; if (!fa.active) break; }
    const T = window.__THREE;
    const bb = new T.Box3().setFromObject(fa.box);
    return { n, stage: fa.stage, seg: fa.seg, t: +fa.elapsed.toFixed(2), c: [(bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2], top: bb.max.y };
  });
  console.log('SEEK ' + JSON.stringify(info));

  const geo = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.scene.updateMatrixWorld(true);          // 强制重算整棵树（否则父级 matrixWorld 是上一帧的）
    const f = (x, n = 4) => +(+x).toFixed(n);
    const lid = fa.lid.children[0];
    const boxM = fa.box.children[0];

    const verts = (m) => {
      m.updateMatrixWorld(true);
      const pa = m.geometry.attributes.position, out = [];
      const p = new T.Vector3();
      for (let i = 0; i < pa.count; i++) { p.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld); out.push([p.x, p.y, p.z]); }
      return out;
    };
    const lv = verts(lid), bv = verts(boxM);
    const ymin = a => Math.min(...a.map(p => p[1])), ymax = a => Math.max(...a.map(p => p[1]));
    const lMin = ymin(lv), lMax = ymax(lv), bMin = ymin(bv), bMax = ymax(bv);
    // 盒顶面一圈顶点（y ≈ bMax）的 x/z 范围
    const topRing = bv.filter(p => p[1] > bMax - 0.0004);
    const ring = {
      x: [f(Math.min(...topRing.map(p => p[0]))), f(Math.max(...topRing.map(p => p[0])))],
      z: [f(Math.min(...topRing.map(p => p[2]))), f(Math.max(...topRing.map(p => p[2])))],
      n: topRing.length,
    };
    // 盖底一圈
    const botRing = lv.filter(p => p[1] < lMin + 0.0004);
    const bring = {
      x: [f(Math.min(...botRing.map(p => p[0]))), f(Math.max(...botRing.map(p => p[0])))],
      z: [f(Math.min(...botRing.map(p => p[2]))), f(Math.max(...botRing.map(p => p[2])))],
      n: botRing.length,
    };
    // 盖体水平中心（底面顶点均值）
    const cAvg = (arr) => [arr.reduce((s, p) => s + p[0], 0) / arr.length, arr.reduce((s, p) => s + p[2], 0) / arr.length];
    const lc = cAvg(botRing), bc = cAvg(topRing);
    const b3 = new T.Box3().setFromBufferAttribute ? null : null;
    return {
      lidVerts: lv.length, boxVerts: bv.length,
      lidY: [f(lMin), f(lMax)], boxY: [f(bMin), f(bMax)],
      gapMm: f((lMin - bMax) * 1000, 2),
      lidBottomRing: bring, boxTopRing: ring,
      dCenterMm: [f((lc[0] - bc[0]) * 1000, 2), f((lc[1] - bc[1]) * 1000, 2)],
      lidLocalBB: (() => { lid.geometry.computeBoundingBox(); const q = lid.geometry.boundingBox; return { min: q.min.toArray().map(x => f(x)), max: q.max.toArray().map(x => f(x)) }; })(),
      boxLocalBB: (() => { boxM.geometry.computeBoundingBox(); const q = boxM.geometry.boundingBox; return { min: q.min.toArray().map(x => f(x)), max: q.max.toArray().map(x => f(x)) }; })(),
      lidChildren: lid.children.length,
      lidWorldQuat: (() => { const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(); lid.matrixWorld.decompose(p, q, s); return { q: q.toArray().map(x => f(x)), yawDeg: f(new T.Euler().setFromQuaternion(q, 'YXZ').y * 180 / Math.PI, 3), pitchDeg: f(new T.Euler().setFromQuaternion(q, 'YXZ').x * 180 / Math.PI, 3), rollDeg: f(new T.Euler().setFromQuaternion(q, 'YXZ').z * 180 / Math.PI, 3) }; })(),
      boxWorldQuat: (() => { const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(); boxM.matrixWorld.decompose(p, q, s); return { yawDeg: f(new T.Euler().setFromQuaternion(q, 'YXZ').y * 180 / Math.PI, 3), pitchDeg: f(new T.Euler().setFromQuaternion(q, 'YXZ').x * 180 / Math.PI, 3) }; })(),
      lidPos: lid.position.toArray().map(x => f(x)), lidRotDeg: lid.rotation.toArray().slice(0, 3).map(x => f(x * 180 / Math.PI, 3)),
      vacMounted: fa.vacMounted, state: fa.state(),
    };
  });
  console.log('GEO ' + JSON.stringify(geo, null, 1));

  const [cx, cy, cz] = info.c;
  const cam = async (pos, tgt, fov, name) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, T = window.__THREE;
      v.controls.enabled = false; v._autoFrame = false;
      v.camera.up.set(0, 1, 0);
      v.camera.position.set(p[0], p[1], p[2]);
      v.camera.fov = f; v.camera.near = 0.01; v.camera.far = 60;
      v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
      v.camera.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(180);
    await pg.screenshot({ path: OUT + name + '.png' });
  };

  // 长焦（≈正交）正视 / 侧视 / 俯视 / 角视
  await cam([cx, info.top - 0.02, cz + 2.6], [cx, info.top - 0.02, cz], 4.5, 'ortho_front');
  await cam([cx - 2.6, info.top - 0.02, cz], [cx, info.top - 0.02, cz], 4.5, 'ortho_left');
  await cam([cx + 2.6, info.top - 0.02, cz], [cx, info.top - 0.02, cz], 4.5, 'ortho_right');
  await cam([cx + 0.001, info.top + 2.6, cz + 0.001], [cx, info.top, cz], 4.5, 'ortho_top');
  await cam([cx + 1.8, info.top + 1.2, cz + 1.8], [cx, info.top - 0.03, cz], 8, 'tele_iso');

  console.log('done ' + JSON.stringify(errs.slice(0, 4)));
  await b.close();
})();
