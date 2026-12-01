/* 流程九 · 末端方形区域定位 v2（第 91 轮）
 * v1 全场景射线太慢（超时）。这一版只做便宜事：
 *   ① 列出「区域附近所有 mesh」——名称 / 世界包围盒 / visible（含合批件）
 *   ② 对少量探针点：先用包围盒筛候选件，再只对候选件做射线 → 得到「这个面属于谁」
 */
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await pg.evaluate(() => { const v = window.__twin; v.setAnimationPlaying(false); if (v.mixer) v.mixer.setTime(0); v.root.updateMatrixWorld(true); });
  await new Promise(r => setTimeout(r, 400));

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    const f = n => (+n).toFixed(4);
    const L = [];
    const bbOf = o => new THREE.Box3().setFromObject(o);
    const REG = new THREE.Box3(new THREE.Vector3(0.60, 1.60, 1.10), new THREE.Vector3(1.25, 2.40, 2.20));

    /* ① 区域内所有 mesh */
    L.push('===== 区域 x0.60~1.25 / y1.60~2.40 / z1.10~2.20 内的 mesh =====');
    const list = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const bb = bbOf(o);
      if (bb.isEmpty() || !bb.intersectsBox(REG)) return;
      list.push({ o, bb, n: o.userData.cn || o.name });
    });
    list.sort((a, b2) => (a.bb.min.y - b2.bb.min.y) || (a.bb.min.z - b2.bb.min.z));
    list.forEach(({ o, bb, n }) => {
      const size = bb.getSize(new THREE.Vector3());
      L.push('  ' + String(n).padEnd(26) + ' vis=' + (o.visible ? 'T' : 'F') + ' mat=' + String(o.material && (o.material.name || o.material.type)).padEnd(10) +
        ' x ' + f(bb.min.x) + '~' + f(bb.max.x) + ' y ' + f(bb.min.y) + '~' + f(bb.max.y) + ' z ' + f(bb.min.z) + '~' + f(bb.max.z) +
        '  size ' + (size.x * 1000).toFixed(0) + '×' + (size.y * 1000).toFixed(0) + '×' + (size.z * 1000).toFixed(0) + 'mm  三角 ' + (o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3));
    });

    /* ② 探针点归属 */
    L.push('');
    L.push('===== 探针点归属（自 2.7 m 向下） =====');
    const pts = [
      [0.78, 1.50], [0.80, 1.45], [0.76, 1.55],
      [0.90, 1.45], [0.90, 1.52], [0.90, 1.58], [0.90, 1.62], [0.90, 1.70], [0.90, 1.80],
      [1.05, 1.50], [1.08, 1.45],
      [0.85, 1.40], [0.95, 1.40], [0.85, 1.60], [0.95, 1.60],
    ];
    const rc = new THREE.Raycaster();
    for (const [x, z] of pts) {
      rc.set(new THREE.Vector3(x, 2.7, z), new THREE.Vector3(0, -1, 0));
      const cand = list.filter(({ bb }) => x >= bb.min.x - 0.002 && x <= bb.max.x + 0.002 && z >= bb.min.z - 0.002 && z <= bb.max.z + 0.002).map(e => e.o);
      const hs = rc.intersectObjects(cand, false);
      if (!hs.length) { L.push(`  (${x.toFixed(2)}, ${z.toFixed(2)}) 无命中  候选 ${cand.length}`); continue; }
      const top = hs.slice(0, 3).map(h => `${(h.object.userData.cn || h.object.name)}@y${h.point.y.toFixed(4)}${h.object.visible ? '' : '(隐)'}`);
      L.push(`  (${x.toFixed(2)}, ${z.toFixed(2)}) 候选 ${cand.length} → ` + top.join('  >  '));
    }
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
