/* 流程九设计取证：碰撞块立边 / 盒子尺寸 / 传送带行程 / 下料机械手转向后的夹爪可达范围 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--use-angle=d3d11','--enable-gpu'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 960 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 2200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const f = n => typeof n === 'number' ? n.toFixed(4) : n;
    const bbOf = o => new THREE.Box3().setFromObject(o);
    const show = (tag, bb) => L.push(tag + ': x ' + f(bb.min.x) + '~' + f(bb.max.x) + ' | y ' + f(bb.min.y) + '~' + f(bb.max.y) + ' | z ' + f(bb.min.z) + '~' + f(bb.max.z) + '  size ' + f(bb.max.x-bb.min.x) + '×' + f(bb.max.y-bb.min.y) + '×' + f(bb.max.z-bb.min.z));

    // 1) 碰撞块（工装78）几何：看立边在哪一侧
    const bump = v.root.getObjectByName('工作台_工装78');
    L.push('--- 碰撞块 ---');
    if (bump) {
      show('bbox', bbOf(bump));
      const g = bump.geometry.clone(); g.applyMatrix4(bump.matrixWorld);
      const pos = g.attributes.position;
      // 按 z 分 8 段统计顶点最高 y，定位立边
      const bb = new THREE.Box3().setFromBufferAttribute(pos);
      const bins = new Array(8).fill(0).map(() => ({ minY: Infinity, maxY: -Infinity, n: 0 }));
      const tmp = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        tmp.fromBufferAttribute(pos, i);
        let k = Math.floor((tmp.z - bb.min.z) / (bb.max.z - bb.min.z) * 8); k = Math.max(0, Math.min(7, k));
        bins[k].minY = Math.min(bins[k].minY, tmp.y); bins[k].maxY = Math.max(bins[k].maxY, tmp.y); bins[k].n++;
      }
      bins.forEach((b2, i) => {
        const z0 = bb.min.z + (bb.max.z - bb.min.z) * i / 8, z1 = bb.min.z + (bb.max.z - bb.min.z) * (i + 1) / 8;
        L.push('  z ' + f(z0) + '~' + f(z1) + '  y ' + f(b2.minY) + '~' + f(b2.maxY) + '  (顶点 ' + b2.n + ')');
      });
    }

    // 2) 传送带：带面与料块循环范围
    L.push('--- 传送带 ---');
    show('台面04', bbOf(v.root.getObjectByName('工作台_台面04')));
    const bs = v.belt && v.belt.src && v.belt.src[0];
    if (bs) show('料块原件', bbOf(bs));
    if (v.belt && v.belt.groups) {
      v.belt.groups.forEach((c, i) => {
        const bb = bbOf(c.g);
        L.push('  料块组' + i + ' z ' + f(bb.min.z) + '~' + f(bb.max.z) + '  x ' + f(bb.min.x) + '~' + f(bb.max.x) + '  y ' + f(bb.min.y) + '~' + f(bb.max.y));
      });
      L.push('  参数 baseZ=' + f(v.belt.baseZ) + ' zStart=' + v.belt.zStart + ' zEnd=' + v.belt.zEnd + ' travel=' + f(v.belt.travel));
    }

    // 3) FLOW_BOX（流程用的盒子）
    L.push('--- FLOW_BOX ---');
    const fb = v.scene.getObjectByName('FLOW_BOX');
    if (fb) { show('box', bbOf(fb)); L.push('  position = ' + fb.position.toArray().map(f).join(', ')); L.push('  visible = ' + fb.visible); }

    // 4) 下料机械手：yaw 90° 时夹爪能到哪
    L.push('--- 下料机械手 ---');
    const g = v.scene.getObjectByName('下料机械手');
    const grip = v.unloadArm.meshes.pla;
    show('当前夹爪包盒', bbOf(grip));
    const saveY = g.rotation.y;
    for (const deg of [90, 180]) {
      g.rotation.y = THREE.MathUtils.degToRad(deg); g.updateMatrixWorld(true);
      const bb = bbOf(grip);
      L.push('  yaw ' + deg + '° → 包盒 x ' + f(bb.min.x) + '~' + f(bb.max.x) + ' | y ' + f(bb.min.y) + '~' + f(bb.max.y) + ' | z ' + f(bb.min.z) + '~' + f(bb.max.z) + '  中心(' + f((bb.min.x+bb.max.x)/2) + ', ' + f((bb.min.y+bb.max.y)/2) + ', ' + f((bb.min.z+bb.max.z)/2) + ')');
      // 各子件世界范围，看悬臂/滑台能覆盖到哪
      const parts = [];
      g.traverse(o => { if (o.isMesh && o.visible) parts.push([o.userData.cn || o.name, bbOf(o)]); });
      const far = parts.map(([n, b]) => [n, Math.min(b.min.z, b.max.z), Math.max(b.min.z, b.max.z)]).sort((a, b2) => a[1] - b2[1]);
      L.push('    z 最小三件：' + far.slice(0, 3).map(a => a[0] + ' z' + f(a[1]) + '~' + f(a[2])).join(' / '));
    }
    g.rotation.y = saveY; g.updateMatrixWorld(true);

    // 5) 台面09（传送带二）带面
    L.push('--- 传送带二 ---');
    show('台面09', bbOf(v.root.getObjectByName('工作台_台面09')));
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})();
