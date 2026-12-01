// 取证：工作台_工装78（用户点名「碰撞块」）的世界包围盒 / 是否已合批 / 近邻件
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1200, height: 840 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAnimationPlaying(false);
    if (v.mixer) v.mixer.setTime(0);
    v.root.updateMatrixWorld(true);
  });
  await new Promise(r => setTimeout(r, 300));

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE;
    const v = window.__twin;
    const f = n => (+n).toFixed(4);
    const L = [];
    const o = v.root.getObjectByName('工作台_工装78');
    if (!o) return ['MISSING 工作台_工装78'];
    const bb = new THREE.Box3().setFromObject(o);
    L.push(`bbox min=(${f(bb.min.x)},${f(bb.min.y)},${f(bb.min.z)}) max=(${f(bb.max.x)},${f(bb.max.y)},${f(bb.max.z)})`);
    L.push(`size=(${f(bb.max.x - bb.min.x)},${f(bb.max.y - bb.min.y)},${f(bb.max.z - bb.min.z)})`);
    L.push(`center=(${f((bb.min.x + bb.max.x) / 2)},${f((bb.min.y + bb.max.y) / 2)},${f((bb.min.z + bb.max.z) / 2)})`);
    L.push(`visible=${o.visible} type=${o.type} material=${(o.material && o.material.name) || '-'}`);
    // 几何包围盒（局部）+ 世界矩阵旋转，判断是否斜置
    if (o.geometry) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const g = o.geometry.boundingBox;
      L.push(`geo local size=(${f(g.max.x - g.min.x)},${f(g.max.y - g.min.y)},${f(g.max.z - g.min.z)})`);
      const q = new THREE.Quaternion(); o.getWorldQuaternion(q);
      const e = new THREE.Euler().setFromQuaternion(q);
      L.push(`world rot deg=(${f(e.x * 57.2958)},${f(e.y * 57.2958)},${f(e.z * 57.2958)})`);
    }
    // 近邻件：中心距 < 0.45 m 的独立 mesh
    const c = bb.getCenter(new THREE.Vector3());
    const near = [];
    v.root.traverse(n => {
      if (!n.isMesh || n === o) return;
      if (!n.geometry) return;
      const nb = new THREE.Box3().setFromObject(n);
      if (nb.isEmpty()) return;
      const d = nb.getCenter(new THREE.Vector3()).distanceTo(c);
      if (d < 0.45) near.push([d, n.name, n.visible]);
    });
    near.sort((a, b2) => a[0] - b2[0]);
    L.push('--- 近邻 0.45m ---');
    near.slice(0, 10).forEach(x => L.push(`${x[0].toFixed(3)} m  ${x[1]}  visible=${x[2]}`));
    // 投影到屏幕：包围盒 8 角
    const cam = v.camera;
    const W = v.stage.clientWidth, H = v.stage.clientHeight;
    const p = new THREE.Vector3();
    const pts = [];
    for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
      p.set(x, y, z).project(cam);
      pts.push([(p.x + 1) / 2 * W, (1 - p.y) / 2 * H]);
    }
    const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
    L.push(`screen x[${f(Math.min(...xs))},${f(Math.max(...xs))}] y[${f(Math.min(...ys))},${f(Math.max(...ys))}]  stage=${W}x${H}`);
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
