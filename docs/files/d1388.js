/* 第 153 轮 · 精确校验：标签圆点屏幕坐标 ↔ 三件投影中心 */
const puppeteer = require('puppeteer-core');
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
  await new Promise(r => setTimeout(r, 2000));

  await pg.evaluate(() => {
    document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.dock,.rail-tab').forEach(e => e.style.display = 'none');
    const st = document.getElementById('stage'); st.style.gridColumn = '1 / -1'; st.style.gridRow = '1 / -1';
    document.getElementById('app').style.gridTemplateColumns = '1fr';
    window.dispatchEvent(new Event('resize'));
  });
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    v._autoFrame = false; v.controls.enabled = false;
    v.camera.position.set(-5.0, 2.35, 0.0);
    v.camera.fov = 32; v.camera.updateProjectionMatrix();
    v.controls.target.set(-2.5, 1.85, -0.65);
    v.camera.lookAt(new T.Vector3(-2.5, 1.85, -0.65));
    v.camera.updateMatrixWorld(true);
  });
  await new Promise(r => setTimeout(r, 900));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const w = window.innerWidth, h = window.innerHeight;
    const proj = m => {
      const b = new T.Box3().setFromObject(m);
      const c = b.getCenter(new T.Vector3());
      const p = c.clone().project(v.camera);
      return { x: Math.round((p.x * 0.5 + 0.5) * w), y: Math.round((-p.y * 0.5 + 0.5) * h) };
    };
    const parts = ['工作台_工装35', '工作台_工装36', '工作台_工装37'].map(n => {
      const m = v.scene.getObjectByName(n);
      return { n, color: '#' + m.material.color.getHexString(), screen: proj(m) };
    });
    const labs = v.labels.filter(l => /成品桥/.test(l.spec.text)).map(l => ({
      text: l.spec.text,
      dot: { x: Math.round(parseFloat(l.dot.style.left) || 0), y: Math.round(parseFloat(l.dot.style.top) || 0) },
      display: l.dot.style.display,
    }));
    return { parts, labs };
  });
  console.log(JSON.stringify(res, null, 1));
  await pg.screenshot({ path: 'tools/qa/_scratch/round153/n1_labels_proof.png' });
  await pg.evaluate(() => { document.querySelector('.lb-layer').style.display = 'none'; });
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: 'tools/qa/_scratch/round153/n2_clean.png' });
  await b.close();
})();
