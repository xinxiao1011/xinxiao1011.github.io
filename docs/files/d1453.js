/* 第 158 轮 c：上白后的校准斜台 —— 校验材质/批次/拾取，并出多角度图 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round158';
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  pg.on('console', m => { const t = m.text(); if (t.includes('[Twin]') && (t.includes('斜台') || t.includes('盒子台') || t.includes('芯片台'))) console.log('LOG ' + t); });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const chk = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const o = v.scene.getObjectByName('工作台_工装105');
    const bb = new T.Box3().setFromObject(o);
    const bt = v.batches.find(x => x.name === 'BATCH_新_深灰件');
    const tri = bt ? (bt.geometry.index ? bt.geometry.index.count / 3 : bt.geometry.attributes.position.count / 3) : -1;
    // 该件 bbox 附近是否还有批次三角面（叠面检测）
    let nearSame = 0;
    if (bt) {
      const p = bt.geometry.attributes.position, B = bb.clone().expandByScalar(0.002);
      for (let i = 0; i < p.count; i++) {
        if (B.containsPoint(new T.Vector3(p.getX(i), p.getY(i), p.getZ(i)))) nearSame++;
      }
    }
    return {
      vis: o.visible, mat: o.material.name, color: '#' + o.material.color.getHexString(),
      rough: o.material.roughness, metal: o.material.metalness, env: o.material.envMapIntensity,
      cc: o.material.clearcoat, normalMap: !!o.material.normalMap, uv: !!o.geometry.attributes.uv,
      bb: [R(bb.min.x), R(bb.max.x), R(bb.min.y), R(bb.max.y), R(bb.min.z), R(bb.max.z)],
      darkBatchTris: tri, batchVertsInRampBox: nearSame,
      visibleBatches: v.batches.filter(x => x.visible).length, totalBatches: v.batches.length,
      parts: document.querySelector('#partCount') ? document.querySelector('#partCount').textContent : '',
    };
  });
  console.log('CHK ' + JSON.stringify(chk));
  const snap = async (n) => { await new Promise(r => setTimeout(r, 500)); await pg.screenshot({ path: DIR + '/' + n + '.png' }); };
  const shoot = async (pos, tgt, fov, name, labels) => {
    await pg.evaluate(({ pos, tgt, fov, labels }) => {
      const v = window.__twin;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = labels ? '' : 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov, labels: !!labels });
    await snap(name);
  };
  await pg.evaluate(() => { const v = window.__twin; v.resetView && v.resetView(); const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = ''; });
  await snap('c1_overview_labels');
  const C = [-0.709, 2.02, 0.444];
  await shoot([-1.35, 2.46, -0.42], C, 34, 'c2_ramp_front');   // 从 −z 看斜面
  await shoot([-0.05, 2.46, 1.30], C, 34, 'c3_ramp_back');     // 从 +z 反向
  await shoot([-1.55, 2.62, 1.45], C, 36, 'c4_ramp_iso');      // 斜上方
  await shoot([-0.71, 3.05, 0.70], C, 32, 'c5_ramp_top');      // 俯视
  await shoot([-1.45, 2.40, -0.55], C, 34, 'c6_ramp_labels', true);
  console.log('PAGEERR ' + JSON.stringify(errs));
  await b.close();
})();
