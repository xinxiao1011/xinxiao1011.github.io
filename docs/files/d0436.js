/* 第 95 轮交付复核：保留横梁 + 蓝色支架，多机位核对配合 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));

  // 隐藏除 横梁(工装63) 与 蓝色支架 之外的所有网格
  const keep = await pg.evaluate(() => {
    const v = window.__twin;
    let kept = 0;
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      const nm = (o.name || '');
      if (/蓝色安装支架/.test(nm)) { kept++; return; }
      if (/工装63/.test(nm)) { kept++; return; }
      o.visible = false;
    });
    return kept;
  });
  console.log('kept meshes:', keep);

  const shot = async (name, pos, tgt, fov) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, THREE = window.__THREE;
      v.setAnimationPlaying(false);
      v.controls.minDistance = 0.02;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      const t = new THREE.Vector3(...tgt);
      v.camera.position.set(...pos);
      v.controls.target.copy(t); v.camera.lookAt(t); v.controls.update();
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: name });
  };

  // 侧视剖切：沿 -x 方向看气缸支架断面（能看出底座是否在槽内）
  await shot('_p3_side.png', [-0.55, 2.045, 1.9210], [-0.8845, 2.030, 1.9210], 14);
  // 前低角：底座与型材顶面接合处
  await shot('_p3_low.png',  [-0.8845, 2.048, 1.760], [-0.8845, 2.028, 1.9210], 20);
  // 斜上：整体三只气缸支架关系
  await shot('_p3_iso.png',  [-0.72, 2.20, 2.05], [-0.80, 2.030, 1.9210], 26);

  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
