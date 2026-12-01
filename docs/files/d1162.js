/* 第 171 轮：流程七「扣盒盖」贴合度体检
 * 量：FLOW_LID 相对 FLOW_BOX 的 x/z 偏移、yaw 差、盖底-口沿间隙；
 *     并与 returnLid()（模型自带归位关系）对比，找出偏差来源。出四个机位特写。
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round171/';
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
  await pg.setViewport({ width: 1400, height: 900 });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });

  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(2000);

  const st = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    fa.trigger();
    let n = 0;
    while (n < 40000) {
      fa.update(0.0333); n++;
      if (fa.stage === 6 && fa.seg >= 11) break;
      if (!fa.active) break;
    }
    v.scene.updateMatrixWorld(true);
    return { n, stage: fa.stage, seg: fa.seg, active: fa.active, elapsed: +fa.elapsed.toFixed(3), lbl: fa.state().segLabel };
  });
  console.log('SEEK ' + JSON.stringify(st));

  const geo = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const f = (x, n = 5) => +(+x).toFixed(n);
    const BB = o => { o.updateMatrixWorld(true); return new T.Box3().setFromObject(o); };
    const fmt = bb => ({ min: bb.min.toArray().map(x => f(x)), max: bb.max.toArray().map(x => f(x)), size: bb.getSize(new T.Vector3()).toArray().map(x => f(x)) });
    const deg = q => (q * 180 / Math.PI).toFixed(3);

    const box = fa.box, lid = fa.lid;
    const boxKids = box.children.filter(c => c.isMesh).map(m => {
      const bb = BB(m);
      // 世界 yaw：从 matrixWorld 取旋转
      const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
      m.matrixWorld.decompose(p, q, s);
      return { name: m.name, mat: m.material && m.material.name, bb: fmt(bb), yawDeg: deg(new T.Euler().setFromQuaternion(q, 'YXZ').y), localEulerDeg: m.rotation.toArray().slice(0, 3).map(x => f(x * 180 / Math.PI, 2)) };
    });

    const lidKid = lid.children[0];
    const lb = BB(lidKid), bb3 = BB(box);
    const lp = new T.Vector3(), lq = new T.Quaternion(), ls = new T.Vector3();
    lidKid.matrixWorld.decompose(lp, lq, ls);
    const lidEuler = new T.Euler().setFromQuaternion(lq, 'YXZ');

    const r = {
      boxPos: box.position.toArray().map(x => f(x)), boxRotDeg: box.rotation.toArray().slice(0, 3).map(x => f(x * 180 / Math.PI, 2)),
      lidPos: lid.position.toArray().map(x => f(x)), lidRotDeg: lid.rotation.toArray().slice(0, 3).map(x => f(x * 180 / Math.PI, 2)),
      lidKidLocal: lidKid.position.toArray().map(x => f(x)), lidKidLocalEulerDeg: lidKid.rotation.toArray().slice(0, 3).map(x => f(x * 180 / Math.PI, 2)),
      lidKidWorldYawDeg: deg(lidEuler.y), lidKidWorldPitchDeg: deg(lidEuler.x), lidKidWorldRollDeg: deg(lidEuler.z),
      lidWorld: fmt(lb), boxWorld: fmt(bb3), boxKids,
      lidParent: lid.parent && lid.parent.name, boxParent: box.parent && box.parent.name,
    };
    // 相对偏差（以盒 bb 为基准）
    r.delta = {
      dxCenter: f(((lb.min.x + lb.max.x) / 2) - ((bb3.min.x + bb3.max.x) / 2)),
      dzCenter: f(((lb.min.z + lb.max.z) / 2) - ((bb3.min.z + bb3.max.z) / 2)),
      gapY: f(lb.min.y - bb3.max.y),                    // 盖底 - 盒顶
      insetLeft: f(lb.min.x - bb3.min.x),
      insetRight: f(bb3.max.x - lb.max.x),
      insetFront: f(lb.min.z - bb3.min.z),
      insetBack: f(bb3.max.z - lb.max.z),
      sizeDiffX: f((bb3.max.x - bb3.min.x) - (lb.max.x - lb.min.x)),
      sizeDiffZ: f((bb3.max.z - bb3.min.z) - (lb.max.z - lb.min.z)),
    };
    // 参考：模型自带归位时的关系
    return r;
  });
  console.log('GEO ' + JSON.stringify(geo, null, 1));

  // 参考位形：returnLid 之后的偏差（这就是「模型原本」的贴合关系）
  const ref = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const f = (x, n = 5) => +(+x).toFixed(n);
    const BB = o => { o.updateMatrixWorld(true); return new T.Box3().setFromObject(o); };
    fa.returnLid();
    v.scene.updateMatrixWorld(true);
    const bb3 = BB(fa.box), lb = BB(fa.boxLid);
    return {
      lidWorld: { min: lb.min.toArray().map(x => f(x)), max: lb.max.toArray().map(x => f(x)), size: lb.getSize(new T.Vector3()).toArray().map(x => f(x)) },
      boxWorld: { min: bb3.min.toArray().map(x => f(x)), max: bb3.max.toArray().map(x => f(x)) },
      delta: {
        dxCenter: f(((lb.min.x + lb.max.x) / 2) - ((bb3.min.x + bb3.max.x) / 2)),
        dzCenter: f(((lb.min.z + lb.max.z) / 2) - ((bb3.min.z + bb3.max.z) / 2)),
        gapY: f(lb.min.y - (bb3.max.y - 0.0191)),
        insetLeft: f(lb.min.x - bb3.min.x), insetRight: f(bb3.max.x - lb.max.x),
        insetFront: f(lb.min.z - bb3.min.z), insetBack: f(bb3.max.z - lb.max.z),
      },
    };
  });
  console.log('REF ' + JSON.stringify(ref, null, 1));

  const shot = async (name, pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, T = window.__THREE;
      v.controls.enabled = false; v._autoFrame = false;
      v.camera.up.set(0, 1, 0);
      v.camera.position.set(p[0], p[1], p[2]);
      v.camera.fov = f || 30;
      v.camera.near = 0.01; v.camera.far = 100;
      v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
      v.camera.updateMatrixWorld(true);
      v.renderer.render(v.scene, v.camera);
    }, pos, tgt, fov);
    await wait(150);
    await pg.screenshot({ path: OUT + name + '.png' });
  };

  const c = geo.boxWorld.min, cM = geo.boxWorld.max;
  const cx = (c[0] + cM[0]) / 2, cz = (c[2] + cM[2]) / 2, cy = cM[1];
  await shot('a_iso', [cx + 0.45, cy + 0.35, cz + 0.45], [cx, cy - 0.04, cz], 30);
  await shot('b_front', [cx + 0.00, cy + 0.09, cz + 0.55], [cx, cy - 0.02, cz], 24);
  await shot('c_side', [cx + 0.55, cy + 0.09, cz - 0.02], [cx, cy - 0.02, cz], 24);
  await shot('d_top', [cx + 0.0001, cy + 0.62, cz + 0.0001], [cx, cy - 0.05, cz], 24);

  console.log(JSON.stringify({ errs: errs.slice(0, 6) }));
  await b.close();
})();
