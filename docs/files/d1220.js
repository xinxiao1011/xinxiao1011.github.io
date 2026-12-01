// 定点环境实测：
//  1) 传送带正上方竖直射线 —— 识别/抬升时盒子会不会顶到摄像机龙门
//  2) 三个落位点盒子四侧水平射线 —— 坑壁/凸台净距
//  3) 盒子抬到 beltAbove 时盒顶上方净空
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9235, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9235/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));

  const res = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
    const f = (x, n = 4) => (+x).toFixed(n);
    const L = [];

    // 把流程物体藏起来，避免自遮挡
    fa.box.visible = false;
    fa.tool.visible = false;
    v.scene.updateMatrixWorld(true);
    if (fa.cassetteBox) for (const m of fa.cassetteBox) m.visible = false;

    const rc = new THREE.Raycaster();
    const skip = o => /^FLOW_/.test(o.name) || /^补_盒台盒子/.test(o.name);
    const cast = (origin, dir, maxD = 4) => {
      rc.set(origin, dir.clone().normalize());
      rc.far = maxD;
      return rc.intersectObject(v.scene, true)
        .filter(h => h.object.isMesh && !skip(h.object) && h.object.visible);
    };

    const S = fa.positions;
    const stations = [
      { n: 'SRC', x: S.src.x, z: S.src.z, seat: S.seat.SRC },
      { n: 'BELT', x: S.belt.x, z: S.belt.z, seat: S.seat.BELT },
      { n: 'FIX', x: S.fix.x, z: S.fix.z, seat: S.seat.FIX },
    ];

    for (const st of stations) {
      L.push(`\n===== ${st.n}  (${f(st.x)}, ${f(st.z)})  支撑面 ${f(st.seat)} =====`);
      const yb = st.seat + 0.0585;          // 盒心
      const boxTop = st.seat + 0.137;

      // 上方竖直射线（从盒顶向上 1.2 m，找头顶障碍）
      const up = cast(new THREE.Vector3(st.x, boxTop + 0.002, st.z), new THREE.Vector3(0, 1, 0), 1.2);
      if (up.length) {
        L.push(`  头顶障碍（盒顶 ${f(boxTop)} 以上）:`);
        for (const h of up.slice(0, 4)) L.push(`    +${f(h.point.y - boxTop, 3)} m  y=${f(h.point.y)}  ${h.object.name || '(无名)'}`);
      } else {
        L.push(`  头顶 1.2 m 内无遮挡 ✓`);
      }

      // 四侧水平射线（盒心高度，找坑壁）
      const dirs = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
      const nm = ['+x', '-x', '+z', '-z'];
      const rows = [];
      for (let i = 0; i < 4; i++) {
        const d = new THREE.Vector3(...dirs[i]);
        const h = cast(new THREE.Vector3(st.x, yb, st.z), d, 0.6);
        const first = h[0];
        const gap = first ? first.distance - 0.055 : 999;
        rows.push(`${nm[i]} 净距 ${first ? f(gap * 1000, 1) + ' mm (' + (first.object.name || '无名') + ')' : '>545 mm ✓'}`);
      }
      L.push('  四侧（盒心高度）: ' + rows.join(' | '));

      // 坑内四侧：盒底下 20 mm 高度（FIX 的坑壁在这个高度）
      const rowsLow = [];
      for (let i = 0; i < 4; i++) {
        const d = new THREE.Vector3(...dirs[i]);
        const h = cast(new THREE.Vector3(st.x, st.seat + 0.020, st.z), d, 0.6);
        const first = h[0];
        rowsLow.push(`${nm[i]} ${first ? f((first.distance - 0.055) * 1000, 1) + ' mm (' + (first.object.name || '无名') + ')' : '>545 ✓'}`);
      }
      L.push('  四侧（坑内 盒底+20mm）: ' + rowsLow.join(' | '));

      // 盒底再往下 3 cm 有没有东西（该位置本来就是支撑面，只报相对）
      const dn = cast(new THREE.Vector3(st.x, yb - 0.0585 + 0.002, st.z), new THREE.Vector3(0, -1, 0), 0.5);
      if (dn.length) {
        const h = dn[0];
        L.push(`  盒底下方 0.0 处命中 y=${f(h.point.y, 4)} (${h.object.name || '无名'})  与盒底差 ${f((st.seat - (yb - 0.0585)) * 0, 1)}`);
      }
    }

    // 抬升态：盒子在 beltAbove 时的盒顶上方净空
    const L0 = fa.positions;
    const lifted = { y: L0.seat.BELT + 0.280 + 0.0585 };  // beltAbove 时盒心 = 指尖 − 0.062
    const topLift = lifted.y + 0.0785;
    const upL = cast(new THREE.Vector3(L0.belt.x, topLift + 0.002, L0.belt.z), new THREE.Vector3(0, 1, 0), 1.2);
    L.push(`\n===== 抬升态（识别/搬运）盒顶 y=${f(topLift)} =====`);
    if (upL.length) for (const h of upL.slice(0, 4)) L.push(`  +${f(h.point.y - topLift, 3)} m  y=${f(h.point.y)}  ${h.object.name || '(无名)'}`);
    else L.push(`  ✓ 盒顶以上 1.2 m 无遮挡`);

    return L.join('\n');
  });
  console.log(res);
  await b.close(); server.close();
})();
