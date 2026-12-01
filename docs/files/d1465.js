/* 第 159 轮 d：改色后 —— 三格盒子四面环视 + 区域体检 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round159';
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 880 });
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  pg.on('console', m => { const t = m.text(); if (t.includes('盒子台盒子配色')) console.log('LOG ' + t); });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1600));
  const chk = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const fb = v.scene.getObjectByName('FLOW_BOX');
    const parts = fb.children.filter(c => c.isMesh).map(c => ({
      n: c.name, mat: c.material.name, col: '#' + c.material.color.getHexString(),
      tri: Math.round(c.geometry.index ? c.geometry.index.count / 3 : c.geometry.attributes.position.count / 3),
      pick: v.meshes.includes(c), orig: c.material === c.userData.matOriginal }));
    // 灰色残留检查：整个盒子台区域里还有没有 #565b60 / #61666c 的件露出
    const gray = [];
    v.scene.traverse(x => {
      if (!x.isMesh || !x.visible || !x.material || !x.material.color) return;
      const h = '#' + x.material.color.getHexString();
      if (h !== '#565b60' && h !== '#61666c') return;
      const bb = new T.Box3().setFromObject(x);
      const c = bb.getCenter(new T.Vector3());
      if (c.x < 1.10 || c.x > 1.40 || c.z < -0.25 || c.z > 0.45 || c.y < 2.0 || c.y > 2.25) return;
      gray.push({ n: x.name, h, y: [R(bb.min.y), R(bb.max.y)], z: [R(bb.min.z), R(bb.max.z)] });
    });
    return { parts, gray, meshes: v.meshes.length, parts302: v.meshes.length };
  });
  console.log('CHK ' + JSON.stringify(chk, null, 1));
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
  const C = [1.235, 2.11, 0.10];
  await shoot([1.235, 2.55, 0.95], C, 34, 'd1_from_pz');
  await shoot([0.95, 2.50, 0.85], C, 34, 'd2_from_negx_pz');
  await shoot([1.52, 2.50, 0.85], C, 34, 'd3_from_posx_pz');
  await shoot([1.235, 2.50, -0.75], C, 34, 'd4_from_nz');
  await shoot([1.235, 2.95, 0.15], C, 34, 'd5_top');
  await shoot([0.95, 2.52, -0.55], C, 34, 'd6_nz_negx');
  console.log('PAGEERR ' + JSON.stringify(errs));
  await b.close();
})();
