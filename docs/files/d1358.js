const puppeteer = require('puppeteer-core');
const OUT = 'tools/qa/_scratch/round148/';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 760 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 2400));
  await pg.evaluate(() => {
    document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.lb-layer').forEach(e => e.style.display = 'none');
    const s = document.getElementById('stage'); s.style.gridColumn = '1 / -1'; s.style.gridRow = '1 / -1';
    document.getElementById('app').style.gridTemplateColumns = '1fr';
    window.dispatchEvent(new Event('resize'));
  });
  const legend = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    // 隐藏合批，显示原分件，按编号上色
    v.scene.traverse(o => { if (o.isMesh && o.name.startsWith('BATCH_')) o.visible = false; });
    const parts = [];
    v.root.traverse(o => { if (o.isMesh && o.material && o.material.name === '新_柜体深灰' && !o.name.startsWith('BATCH_')) parts.push(o); });
    parts.sort((a, b) => a.name.localeCompare(b.name));
    const cols = ['#ff3b30','#ff9500','#ffcc00','#4cd964','#34c759','#5ac8fa','#007aff','#5856d6','#af52de','#ff2d55',
                  '#a2845e','#8e8e93','#00c7be','#ff6482','#30b0c7','#bf5af2','#ff9f0a','#32d74b','#64d2ff','#0a84ff'];
    const out = [];
    parts.forEach((o, i) => {
      const c = cols[i % cols.length];
      const m = new T.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.05 });
      m.name = 'DBG_' + i;
      o.material = m; o.visible = true;
      const bb = new T.Box3().setFromObject(o); const cc = bb.getCenter(new T.Vector3());
      out.push(`${i}:${o.name.replace('工作台_','')} ${c} c=${cc.x.toFixed(2)},${cc.y.toFixed(2)},${cc.z.toFixed(2)}`);
    });
    return out;
  });
  console.log(legend.join('\n'));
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
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: OUT + name + '.png' });
  };
  await cam([0, 1.0, 12.5], [0, 0.9, 0], 32, 'd_zplus');
  await cam([0, 1.0, -12.5], [0, 0.9, 0], 32, 'd_zminus');
  await cam([12.5, 1.0, 0], [0, 0.9, 0], 32, 'd_xplus');
  await cam([-12.5, 1.0, 0], [0, 0.9, 0], 32, 'd_xminus');
  console.log('shots ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
