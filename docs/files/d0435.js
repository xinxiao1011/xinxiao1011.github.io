/* 第 95 轮复核：6 只 blue 件的世界包围盒 + 单件隔离出图 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));

  const info = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAnimationPlaying(false);
    const out = [];
    const bs = (v.blueBrackets || []).map(x => x.meshes && x.meshes.blue).filter(Boolean);
    bs.forEach((m, i) => {
      m.updateWorldMatrix(true, true);
      const bb = new THREE.Box3().setFromObject(m);
      out.push({
        i,
        name: m.name || '',
        x: [+bb.min.x.toFixed(4), +bb.max.x.toFixed(4)],
        y: [+bb.min.y.toFixed(4), +bb.max.y.toFixed(4)],
        z: [+bb.min.z.toFixed(4), +bb.max.z.toFixed(4)],
        tris: m.geometry.index ? m.geometry.index.count / 3 : m.geometry.attributes.position.count / 3,
      });
    });
    return out;
  });
  console.log(JSON.stringify(info, null, 1));

  // 隔离：只留第 2 只蓝色件 + 横梁可见，其余隐藏
  const shot = async (name, pos, tgt, fov) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, THREE = window.__THREE;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      const t = new THREE.Vector3(...tgt);
      v.camera.position.set(...pos);
      v.controls.target.copy(t); v.camera.lookAt(t); v.controls.update();
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: name });
  };

  await pg.evaluate(() => {
    const v = window.__twin;
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      const nm = (o.name || '') + '|' + (o.userData && o.userData.part || '');
      o.userData.__ov = o.visible;
      if (/蓝色安装支架/.test(nm)) return;      // 保留 6 只支架
      o.visible = false;
    });
  });
  await shot('_p2_brk_iso.png', [-0.83, 2.14, 1.72], [-0.8845, 2.035, 1.9210], 22);
  await shot('_p2_brk_front.png', [-0.8845, 2.04, 1.70], [-0.8845, 2.030, 1.925], 20);
  await shot('_p2_brk_side.png', [-0.60, 2.05, 1.925], [-0.8845, 2.030, 1.925], 16);
  await shot('_p2_brk_below.png', [-0.8845, 1.99, 1.78], [-0.8845, 2.028, 1.921], 20);

  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
