/* 第 162 轮 d：加热台上色后体检 + 多角度截图 + 叠面检查 + 拾取 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round162';
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  pg.on('console', m => { const t = m.text(); if (t.includes('[Twin]') && t.includes('加热台')) console.log('LOG ' + t); });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const snap = async (n) => { await new Promise(r => setTimeout(r, 500)); await pg.screenshot({ path: DIR + '/' + n + '.png' }); };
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
    await snap(name);
  };
  // 体检数据
  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const res = { meshes: {}, batch: {}, pick: {}, dup: 0 };
    // 两件是否在场景 + 面数 + 材质
    for (const nm of ['加热台_顶板', '加热台_机身']) {
      const m = v.scene.getObjectByName(nm);
      res.meshes[nm] = m ? {
        tri: m.geometry.index ? m.geometry.index.count / 3 : m.geometry.attributes.position.count / 3,
        color: '#' + m.material.color.getHexString(),
        matName: m.material.name,
        parent: m.parent.name,
        inPick: v.meshes.includes(m),
      } : null;
    }
    // 原件
    const o = v.scene.getObjectByName('工作台_工装72');
    res.orig = o ? { vis: o.visible, hasSpan: !!(o.userData && o.userData.batchSpan), cn: o.userData.cn } : null;
    // 批次剩余面数 + 是否还有工装72 的三角面（叠面检查：870 面应已从批次剔除）
    const batch = v.scene.getObjectByName('BATCH_新_深灰件');
    if (batch) {
      res.batch.tri = batch.geometry.index ? batch.geometry.index.count / 3 : batch.geometry.attributes.position.count / 3;
      // 检查批次里是否还残留落在工装72 包围盒内的顶点
      const bb = new T.Box3().setFromObject(v.scene.getObjectByName('加热台_机身'));
      const pos = batch.geometry.attributes.position, idx = batch.geometry.index;
      let inside = 0;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        if (x > bb.min.x - 0.001 && x < bb.max.x + 0.001 && y > bb.min.y - 0.001 && y < bb.max.y + 0.001 && z > bb.min.z - 0.001 && z < bb.max.z + 0.001) inside++;
      }
      res.batch.insideVerts = inside;
    }
    return res;
  });
  console.log('INFO', JSON.stringify(info, null, 1));
  // 多角度
  const C = [-0.412, 1.79, -0.528];
  await shoot([-1.55, 2.55, 0.85], C, 34, 'd1_hot_iso');
  await shoot([-0.412, 1.95, 0.65], C, 34, 'd2_hot_front');
  await shoot([-0.412, 2.95, -0.40], C, 34, 'd3_hot_top');
  await shoot([-0.05, 1.60, 0.30], C, 34, 'd4_hot_low');
  await b.close();
})();
