/* 第 163 轮 z2：raycast 验证 6 颗芯片 + 生成放大交付图 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round163';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));

  // raycast：从上方射向 6 个芯片中心，确认命中
  const rays = await pg.evaluate(() => {
    const v = window.__twin;
    const THREE = window.__THREE;
    const results = [];
    // 6 个芯片中心（世界）：芯片行 x=2.0226，空行 x=2.1532；z 三列 -0.078/0.110/0.301
    const centers = [
      ['旧75', 2.0226, -0.078], ['旧76', 2.0226, 0.110], ['旧77', 2.0226, 0.301],
      ['新1', 2.1532, -0.078], ['新2', 2.1532, 0.110], ['新3', 2.1532, 0.301],
    ];
    const raycaster = new THREE.Raycaster();
    for (const [n, cx, cz] of centers) {
      const origin = new THREE.Vector3(cx, 3.0, cz);
      const dir = new THREE.Vector3(0, -1, 0);
      raycaster.set(origin, dir);
      raycaster.far = 2.0;
      const hits = raycaster.intersectObjects(v.scene.children, true);
      // 找第一个命中的 mesh（排除地面/灯光）
      let hit = null;
      for (const h of hits) {
        if (h.object.isMesh && h.object.material) { hit = h; break; }
      }
      if (hit) {
        results.push({ name: n, hit: hit.object.name, mat: hit.object.material.name,
          color: hit.object.material.color ? '#'+hit.object.material.color.getHexString() : '?',
          point: hit.point.toArray().map(x=>+x.toFixed(4)) });
      } else {
        results.push({ name: n, hit: 'NONE' });
      }
    }
    return results;
  });
  console.log('raycast 结果：');
  for (const r of rays) console.log('  ' + r.name + ' -> ' + r.hit + ' (' + (r.mat||'') + ' ' + (r.color||'') + ')');

  // 生成放大交付图：聚焦芯片台
  await pg.evaluate(() => {
    const v = window.__twin;
    document.querySelectorAll('.hud,.panel,.dock,.footer,.docbar,.docdrawer,.lb-layer,.overlay,.brand,.kpi-grid,.joint-grid,.data-card,.clock,.card-info,.log').forEach(el => el.style.display = 'none');
  });
  const snap = async (n) => { await new Promise(r => setTimeout(r, 400)); await pg.screenshot({ path: DIR + '/' + n + '.png' }); console.log('shot', n); };
  const shoot = async (pos, tgt, fov, name) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov });
    await snap(name);
  };
  const C = [2.09, 2.38, 0.11];
  await shoot([2.09, 2.60, 0.11], C, 24, 'K1_交付_俯视');
  await shoot([1.75, 2.50, 0.70], C, 26, 'K2_交付_斜视1');
  await shoot([2.45, 2.50, -0.50], C, 26, 'K3_交付_斜视2');
  await b.close();
})();
