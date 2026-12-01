/* 第 158 轮 d：拾取 / 高亮回退 / 部件树行 校验 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round158';
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  // 1) 直接用射线在斜面上打一点，看命中谁
  const ray = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const o = v.scene.getObjectByName('工作台_工装105');
    const bb = new T.Box3().setFromObject(o);
    const c = bb.getCenter(new T.Vector3());
    const rc = new T.Raycaster();
    // 从斜面正上方偏 −z 打下来（斜面法线朝 −z 上方）
    const dir = new T.Vector3(0.0055, 0.6421, -0.7666).normalize();
    const from = c.clone().addScaledVector(dir, 0.6);
    rc.set(from, dir.clone().negate());
    const hits = rc.intersectObjects(v.meshes, false).slice(0, 4)
      .map(h => ({ n: h.object.name, d: R(h.distance), p: [R(h.point.x), R(h.point.y), R(h.point.z)], vis: h.object.visible }));
    return { center: [R(c.x), R(c.y), R(c.z)], hits };
  });
  console.log('RAY ' + JSON.stringify(ray));
  // 2) 选中 → 看材质与信息卡，再取消 → 看是否回到 #F6F7F3
  const sel = await pg.evaluate(() => {
    const v = window.__twin;
    const o = v.scene.getObjectByName('工作台_工装105');
    v.select(o);
    const hi = { mat: o.material.name, color: '#' + o.material.color.getHexString() };
    v.renderer.render(v.scene, v.camera);
    return hi;
  });
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: DIR + '/d1_selected.png' });
  const after = await pg.evaluate(() => {
    const v = window.__twin;
    v.clearSelection();
    const o = v.scene.getObjectByName('工作台_工装105');
    v.renderer.render(v.scene, v.camera);
    return { mat: o.material.name, color: '#' + o.material.color.getHexString(), back: o.material === o.userData.matOriginal };
  });
  console.log('SEL ' + JSON.stringify(sel) + ' AFTER ' + JSON.stringify(after));
  // 3) 部件树里是否有这一行
  const tree = await pg.evaluate(() => {
    const rows = [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && /工装105/.test(e.textContent || ''));
    return rows.slice(0, 4).map(e => ({ tag: e.tagName, cls: e.className, txt: e.textContent.trim().slice(0, 40), vis: e.offsetParent !== null }));
  });
  console.log('TREE ' + JSON.stringify(tree));
  console.log('PAGEERR ' + JSON.stringify(errs));
  await b.close();
})();
