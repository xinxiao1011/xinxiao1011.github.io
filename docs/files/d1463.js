/* 第 159 轮 b：142/143/三格盒子/FLOW_BOX 的准确位置 + 三格特写 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round159';
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const pick = n => {
      const o = v.scene.getObjectByName(n);
      if (!o) return { n, miss: true };
      const bb = new T.Box3().setFromObject(o);
      return { n, vis: o.visible, mat: o.material && o.material.name, col: o.material && o.material.color && '#' + o.material.color.getHexString(),
        tri: Math.round(o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3),
        x: [R(bb.min.x), R(bb.max.x)], y: [R(bb.min.y), R(bb.max.y)], z: [R(bb.min.z), R(bb.max.z)] };
    };
    const names = ['工作台_工装142', '工作台_工装143', '工作台_工装03', '工作台_工装02'];
    const res = names.map(pick);
    const boxes = (v.cassetteBoxKeep || []).map(m => pick(m.name));
    return { res, boxes };
  });
  console.log(JSON.stringify(info, null, 1));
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
  await shoot([0.10, 2.55, -0.65], [0.15, 2.12, -1.24], 34, 'b1_cells');
  await shoot([0.55, 2.60, -0.85], [0.15, 2.12, -1.24], 34, 'b2_cells_r');
  await shoot([1.24, 2.60, 0.55], [1.24, 2.12, -0.08], 34, 'b3_flowbox');
  await b.close();
})();
