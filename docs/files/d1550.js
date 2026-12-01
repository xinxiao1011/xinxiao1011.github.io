// 量：流程八抓取姿态下，爪口张开方向 vs 盒子四个面是否对齐（斜抓会撞角）
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9312, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9312/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1000);

  const L = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const f = (n, d = 4) => +(+n).toFixed(d);
    const mm = n => +((n) * 1000).toFixed(1);
    const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
    const setP = p => {
      fa.rigs.J1.quaternion.setFromAxisAngle(YAX, p[0]);
      fa.rigs.J2.quaternion.setFromAxisAngle(XAX, p[1]);
      fa.rigs.J3.quaternion.setFromAxisAngle(XAX, p[2]);
      fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
      fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - p[1] - p[2]);
      fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, p[0]);
      v.root.updateMatrixWorld(true);
    };
    fa.setToolMounted(true); fa.setGripMounted(true);
    const sc = Math.abs(fa.tool.getWorldScale(new T.Vector3()).x) || 1;
    const setGrip = gr => {
      const target = fa.jawWorld.closed + (fa.jawWorld.open - fa.jawWorld.closed) * (1 - gr);
      const x = target / sc - fa.jawPadInner;
      (fa.jaws || []).forEach(j => { j.jaw.position.x = j.s * x; });
      v.scene.updateMatrixWorld(true);
    };
    const jc = n => { const o = v.scene.getObjectByName(n); return new T.Box3().setFromObject(o).getCenter(new T.Vector3()); };

    out.push('=== 固定台抓取姿态 KF8.boxGrip8 = {1.0483, 0.4882, 0.7348} ===');
    setP([1.0483, 0.4882, 0.7348]); setGrip(-0.34);
    let P = jc('FLOW_TOOL_JAWP'), N = jc('FLOW_TOOL_JAWN');
    let axis = P.clone().sub(N);
    out.push(`  爪口中心 (${f(P.x)}, ${f(P.y)}, ${f(P.z)}) / (${f(N.x)}, ${f(N.y)}, ${f(N.z)})`);
    out.push(`  张开方向 (${f(axis.x, 3)}, ${f(axis.y, 3)}, ${f(axis.z, 3)})  方位角 ${f(Math.atan2(axis.z, axis.x) * 180 / Math.PI, 2)}°  开口 ${mm(axis.length())} mm`);
    const gp = fa.gripPoint();
    out.push(`  gripPoint (${f(gp.x)}, ${f(gp.y)}, ${f(gp.z)})`);

    // 盒体 bbox（固定台原位）
    v.scene.updateMatrixWorld(true);
    const bx = new T.Box3().setFromObject(fa.box);
    out.push(`  盒 bbox x[${f(bx.min.x)},${f(bx.max.x)}] y[${f(bx.min.y)},${f(bx.max.y)}] z[${f(bx.min.z)},${f(bx.max.z)}]`);

    // 两个爪片在「盒坐标系」下的占位：把爪片顶点转到盒局部
    const evalJaw = (name, gr2) => {
      setGrip(gr2); v.scene.updateMatrixWorld(true);
      const o = v.scene.getObjectByName(name);
      const jb = new T.Box3().setFromObject(o);
      // 与盒 bbox 的三轴重叠（负=有空隙）
      const ox = Math.min(jb.max.x, bx.max.x) - Math.max(jb.min.x, bx.min.x);
      const oy = Math.min(jb.max.y, bx.max.y) - Math.max(jb.min.y, bx.min.y);
      const oz = Math.min(jb.max.z, bx.max.z) - Math.max(jb.min.z, bx.min.z);
      return { jb, ox, oy, oz };
    };
    [[-0.34, '夹紧 113.2'], [0, '全开 105'], [1, '全闭 81'], [-1, '超开 129']].forEach(([g2, tag]) => {
      const A = evalJaw('FLOW_TOOL_JAWP', g2), B = evalJaw('FLOW_TOOL_JAWN', g2);
      out.push(`  grip=${g2} (${tag}):`);
      out.push(`     JAWP bbox x[${f(A.jb.min.x)},${f(A.jb.max.x)}] z[${f(A.jb.min.z)},${f(A.jb.max.z)}]  与盒重叠 x ${mm(A.ox)} z ${mm(A.oz)}`);
      out.push(`     JAWN bbox x[${f(B.jb.min.x)},${f(B.jb.max.x)}] z[${f(B.jb.min.z)},${f(B.jb.max.z)}]  与盒重叠 x ${mm(B.ox)} z ${mm(B.oz)}`);
    });

    // 试 j1 = 0 / 90 / 180 / 270（爪口对齐盒面）时，该点是否可达
    out.push('');
    out.push('=== 若强制 j1 取 45° 的整数倍（爪口与盒面平行），该目标点可达性 ===');
    const face = (p, offY, Zg) => { setP(p); return new T.Vector3(0, offY, Zg).applyMatrix4(fa.rigs.J6.matrixWorld); };
    // 测 gripPoint 局部偏移
    setP([1.0483, 0.4882, 0.7348]);
    const gp0 = fa.gripPoint();
    const loc = gp0.clone().applyMatrix4(new T.Matrix4().copy(fa.rigs.J6.matrixWorld).invert());
    const Zg = loc.z, offY = loc.y;
    out.push(`  gripPoint J6 局部 (${f(loc.x, 5)}, ${f(offY, 5)}, ${f(Zg, 5)})`);
    const T3 = { x: 0.4165, y: 2.0913, z: 0.1233 };
    const solve23 = (j1f, t) => {   // 固定 j1，反解 j2/j3 使 y 与水平距离同时命中（最小二乘 2 维）
      let best = { n: 9 };
      for (let j2 = -0.85; j2 <= 1.55; j2 += 0.01)
        for (let j3 = -0.95; j3 <= 1.05; j3 += 0.01) {
          const g = face([j1f, j2, j3], offY, Zg);
          const n = Math.hypot(g.x - t.x, g.y - t.y, g.z - t.z);
          if (n < best.n) best = { n, j2, j3, g };
        }
      return best;
    };
    [0, Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4, Math.PI, -Math.PI / 4, -Math.PI / 2].forEach(j1f => {
      const r = solve23(j1f, T3);
      // 该 j1 下爪口方向
      setP([j1f, r.j2, r.j3]); setGrip(-0.34);
      const p2 = jc('FLOW_TOOL_JAWP'), n2 = jc('FLOW_TOOL_JAWN');
      const ax = p2.clone().sub(n2);
      const az = Math.atan2(ax.z, ax.x) * 180 / Math.PI;
      out.push(`  j1=${f(j1f, 4)} (${f(j1f * 180 / Math.PI, 1)}°): 最佳 j2=${f(r.j2, 3)} j3=${f(r.j3, 3)} 残差 ${mm(r.n)} mm  爪口方位 ${f(az, 1)}°  爪口中心 (${f(r.g.x, 4)}, ${f(r.g.y, 4)}, ${f(r.g.z, 4)})`);
    });
    return out.join('\n');
  });
  console.log(L);
  await b.close(); server.close();
})();
