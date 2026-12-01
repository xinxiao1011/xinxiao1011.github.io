/* 第 158 轮 b：校准斜台现状三视图 + 孤立显示，确认部件本体范围（含黑色支腿归属） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round158';
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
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
  const C = [-0.709, 2.025, 0.444];
  await shoot([-1.55, 2.55, 1.35], C, 36, 'b1_now_iso');
  await shoot([-0.70, 2.30, 1.60], C, 34, 'b2_now_front');
  await shoot([-0.70, 2.95, 0.60], C, 34, 'b3_now_top');
  // 孤立：只留 工装105，其余全隐
  await pg.evaluate(() => {
    const v = window.__twin;
    window.__isoRestore = [];
    v.scene.traverse(x => {
      if (!x.isMesh || x.name === '工作台_工装105') return;
      window.__isoRestore.push([x, x.visible]);
      x.visible = false;
    });
    const o = v.scene.getObjectByName('工作台_工装105');
    o.visible = true;
    o.material = o.material.clone();
    o.material.color.set(0xff2d55); o.material.emissive = new window.__THREE.Color(0x551018);
    o.material.needsUpdate = true;
    v.scene.background = new window.__THREE.Color(0x0b0d10);
  });
  await shoot([-1.55, 2.55, 1.35], C, 36, 'b4_isolate_iso');
  await shoot([-0.70, 2.30, 1.60], C, 34, 'b5_isolate_front');
  await b.close();
})();
