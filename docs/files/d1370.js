/* 第 150 轮 · 铝型材材质审看（改材质后） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round150/';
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
    const out = { mats: [], calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles };
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible || !o.userData.isBatch) return;
      if (!(o.material.name || '').includes('柜体')) return;
      out.mats.push({
        name: o.name, mat: o.material.name, type: o.material.type,
        color: '#' + o.material.color.getHexString(),
        rough: o.material.roughness, metal: o.material.metalness,
        env: o.material.envMapIntensity,
        uv: !!o.geometry.attributes.uv,
        roughMap: !!o.material.roughnessMap, normalMap: !!o.material.normalMap,
        verts: o.geometry.attributes.position.count,
      });
    });
    return out;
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
    await new Promise(r => setTimeout(r, 600));
    await pg.screenshot({ path: OUT + name + '.png' });
  };
  await cam([3.9, 1.05, 5.1], [0.6, 0.95, 1.9], 34, 'b1_end');
  await cam([5.4, 1.15, 0.2], [1.3, 0.95, -1.4], 36, 'b2_drawer');
  await cam([2.6, 1.35, -3.4], [0.25, 0.8, 0.4], 40, 'b3_body');
  await cam([3.2, 1.9, 3.2], [0.2, 0.9, 0.2], 42, 'b4_iso');
  await cam([2.2, 1.0, 3.9], [0.3, 0.95, 2.2], 26, 'b5_close');   // 端面近景
  fs.writeFileSync(OUT + 'console_b.txt', logs.join('\n'));
  console.log('--- console ---');
  console.log(logs.filter(l => /Twin|ERROR|error|WARN/.test(l)).slice(0, 30).join('\n'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
