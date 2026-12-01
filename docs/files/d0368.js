// 取证：静止位姿下 机械臂/夹爪/传送带/候选固定台 的世界坐标与关节几何
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9177, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  await pg.goto('http://127.0.0.1:9177/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  // 暂停动画，并把 mixer 归零到静止位姿
  await pg.evaluate(() => { const v = window.__twin; v.setAnimationPlaying(false); if (v.mixer) v.mixer.setTime(0); v.root.updateMatrixWorld(true); });
  await new Promise(r => setTimeout(r, 400));

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE;
    const v = window.__twin;
    const L = [];
    const f = n => (+n).toFixed(4);
    const v3 = (x, y, z) => `(${f(x)},${f(y)},${f(z)})`;
    const get = n => v.root.getObjectByName(n);

    // 关节世界原点 + 局部四元数
    for (let i = 1; i <= 6; i++) {
      const j = get('RIG_J' + i);
      if (!j) { L.push('J' + i + ' MISSING'); continue; }
      const p = j.getWorldPosition(new THREE.Vector3());
      L.push(`J${i} world ${v3(p.x, p.y, p.z)}  localQ=(${f(j.quaternion.x)},${f(j.quaternion.y)},${f(j.quaternion.z)},${f(j.quaternion.w)})`);
    }

    // 关节间的世界距离（link 长度，静止位姿）
    const dist = (a, b) => { const A = get(a), B = get(b); if (!A || !B) return null; return A.getWorldPosition(new THREE.Vector3()).distanceTo(B.getWorldPosition(new THREE.Vector3())); };
    L.push('LINKS J1-J2=' + f(dist('RIG_J1', 'RIG_J2')) + '  J2-J3=' + f(dist('RIG_J2', 'RIG_J3')) + '  J3-J5=' + f(dist('RIG_J3', 'RIG_J5')) + '  J5-J4=' + f(dist('RIG_J5', 'RIG_J4')) + '  J4-J6=' + f(dist('RIG_J4', 'RIG_J6')));

    // 部件包围盒（世界）
    const bbox = n => {
      const o = get(n);
      if (!o) return n + ' MISSING';
      const b = new THREE.Box3().setFromObject(o);
      return `${n} min=${v3(b.min.x, b.min.y, b.min.z)} max=${v3(b.max.x, b.max.y, b.max.z)} size=${v3(b.max.x-b.min.x, b.max.y-b.min.y, b.max.z-b.min.z)} center=${v3((b.min.x+b.max.x)/2,(b.min.y+b.max.y)/2,(b.min.z+b.max.z)/2)}`;
    };
    L.push('--- PARTS ---');
    for (const n of [
      '工作台_台面04',            // 传送带
      '工作台_工装149', '工作台_工装140', // 料块(盒子)
      '工作台_工装03',            // 盒子台(候选固定台)
      '工作台_工装142', '工作台_工装143', // 盒子台的两个盒位凸台
      '工作台_工装45',            // 候选固定台
      '工作台_工装78',
      '工作台_工装01',            // 末端放置台
      '工作台_工装02',            // 芯片台
      '工作台_工装72',            // 加热台
      '工作台_工装05', '工作台_工装13', // 井升推料台
      '工件_绿块',
      '工作台_工装71',            // HMI
      '补_夹爪_蓝色本体',          // 夹爪本体
      'IRB_BASE',
      '工作台_台面01',
    ]) L.push(bbox(n));

    // 夹爪指尖（爪头1 和 爪头-1 的中心，代表夹持点）
    const tip1 = get('补_夹爪_爪头1'), tipm = get('补_夹爪_爪头-1');
    if (tip1 && tipm) {
      const b1 = new THREE.Box3().setFromObject(tip1);
      const b2 = new THREE.Box3().setFromObject(tipm);
      const c1 = b1.getCenter(new THREE.Vector3()), c2 = b2.getCenter(new THREE.Vector3());
      L.push('GRIP-OPEN-CENTER ' + v3((c1.x+c2.x)/2, (c1.y+c2.y)/2, (c1.z+c2.z)/2));
      L.push('  tip1 ' + v3(c1.x,c1.y,c1.z) + '  tip-1 ' + v3(c2.x,c2.y,c2.z));
      L.push('  finger-gap=' + f(c1.distanceTo(c2)));
    }

    // 抓取/放置候选点的世界坐标（静止时）
    const beltBox = new THREE.Box3().setFromObject(get('工作台_台面04'));
    L.push('BELT-TOP-Y=' + f(beltBox.max.y) + '  belt-center=' + v3((beltBox.min.x+beltBox.max.x)/2, beltBox.max.y, (beltBox.min.z+beltBox.max.z)/2));
    const chip = new THREE.Box3().setFromObject(get('工作台_工装149'));
    L.push('CHIP-TOP=' + v3((chip.min.x+chip.max.x)/2, chip.max.y, (chip.min.z+chip.max.z)/2));

    // J6 到夹爪指尖的竖直偏移
    const j6 = get('RIG_J6').getWorldPosition(new THREE.Vector3());
    const grip = get('补_夹爪_蓝色本体');
    const gb = new THREE.Box3().setFromObject(grip).getCenter(new THREE.Vector3());
    L.push('J6->grip-vec=' + v3(gb.x-j6.x, gb.y-j6.y, gb.z-j6.z));

    return L.join('\n');
  });
  fs.writeFileSync(path.join(ROOT, '_checks/action_probe.txt'), out);
  console.log(out);
  // 截图 3 张：默认视角、俯视
  await pg.screenshot({ path: path.join(ROOT, '_checks/ap_def.png') });
  await pg.evaluate(() => { const v = window.__twin; const box = new THREE.Box3().setFromObject(v.root); const c = box.getCenter(new THREE.Vector3()); v.camera.position.set(c.x, c.y + box.getSize(new THREE.Vector3()).y * 2.2, c.z + 0.01); v.camera.lookAt(c); });
  await new Promise(r => setTimeout(r, 300));
  await pg.screenshot({ path: path.join(ROOT, '_checks/ap_top.png') });
  await b.close(); server.close();
})();
