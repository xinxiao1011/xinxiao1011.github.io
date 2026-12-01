// 流程八前置量测：流程七终态的 盒+盖 装配体 / 固定台坑位侧向余量 / 上方净空 /
// 传送带几何 / 替身夹爪开口几何（vs 109.8 mm 盒宽）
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
  await new Promise(r => server.listen(9294, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9294/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const mm = n => +((n) * 1000).toFixed(2);
    const f = (n, d = 4) => +(+n).toFixed(d);
    const bb = o => new T.Box3().setFromObject(o);
    const fmt = (tag, B) => B.isEmpty() ? `${tag}: 空`
      : `${tag}: x[${f(B.min.x)},${f(B.max.x)}] y[${f(B.min.y)},${f(B.max.y)}] z[${f(B.min.z)},${f(B.max.z)}]  尺寸 ${mm(B.max.x - B.min.x)}×${mm(B.max.y - B.min.y)}×${mm(B.max.z - B.min.z)} mm`;

    // ── 跑完七段 ──
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 90000) fa.update(0.02);
    v.scene.updateMatrixWorld(true);
    out.push('=== 流程七终态 ===');
    out.push(`stage=${fa.stage} seg=${fa.seg} elapsed=${f(fa.elapsed, 2)} active=${fa.active}`);

    const boxBB = bb(fa.box), lidBB = bb(fa.lid);
    out.push(fmt('盒 FLOW_BOX', boxBB));
    out.push(`盒 position (${f(fa.box.position.x)}, ${f(fa.box.position.y)}, ${f(fa.box.position.z)})  盒内子件数 ${fa.box.children.filter(c => c.isMesh).length}`);
    out.push(fmt('盒盖 FLOW_LID', lidBB));
    out.push(`盒盖载体 position (${f(fa.lid.position.x)}, ${f(fa.lid.position.y)}, ${f(fa.lid.position.z)}) visible=${fa.lid.visible}`);
    out.push(`盖底 − 盒顶 = ${mm(lidBB.min.y - boxBB.max.y)} mm   （负=盖沉进盒里）`);
    out.push(`装配体总高 ${mm(Math.max(boxBB.max.y, lidBB.max.y) - Math.min(boxBB.min.y, lidBB.min.y))} mm`);

    // ── 射线 ──
    const rc = new T.Raycaster();
    const tg = []; v.scene.traverse(o => { if (o.isMesh && o.visible !== false) tg.push(o); });
    const hit = (o, d, far) => {
      rc.set(o, d); rc.far = far;
      return rc.intersectObjects(tg, false).filter(q => q.distance > 0.0008)[0] || null;
    };
    const up = new T.Vector3(0, 1, 0), down = new T.Vector3(0, -1, 0);

    out.push('');
    out.push('=== 盒上方净空（从盖顶往上）===');
    const cx = (boxBB.min.x + boxBB.max.x) / 2, cz = (boxBB.min.z + boxBB.max.z) / 2;
    [[cx, cz, '盒心'], [cx, boxBB.min.z + 0.02, '盒前'], [cx, boxBB.max.z - 0.02, '盒后']].forEach(([x, z, t]) => {
      const h = hit(new T.Vector3(x, lidBB.max.y + 0.002, z), up, 1.4);
      out.push(`  ${t} (${f(x, 3)}, ${f(z, 3)}) 从 ${f(lidBB.max.y + 0.002)} → ${h ? f(lidBB.max.y + 0.002 + h.distance) + ' (' + (h.object.name || '?') + ')' : '通透到 ' + f(lidBB.max.y + 1.4)}`);
    });

    out.push('');
    out.push('=== 盒四周侧向余量（从盒壁向外打，看第一个障碍）===');
    const hgt = [lidBB.max.y - 0.01, lidBB.max.y - 0.05, boxBB.max.y - 0.02, boxBB.max.y - 0.06, boxBB.max.y - 0.09];
    hgt.forEach(y => {
      const row = [];
      [['+X', new T.Vector3(1, 0, 0), boxBB.max.x], ['-X', new T.Vector3(-1, 0, 0), boxBB.min.x],
       ['+Z', new T.Vector3(0, 0, 1), boxBB.max.z], ['-Z', new T.Vector3(0, 0, -1), boxBB.min.z]].forEach(([t, d, edge]) => {
        const o = t[0] === '+' ? new T.Vector3(t[1] === 'X' ? edge + 0.001 : cx, y, t[1] === 'Z' ? edge + 0.001 : cz)
                               : new T.Vector3(t[1] === 'X' ? edge - 0.001 : cx, y, t[1] === 'Z' ? edge - 0.001 : cz);
        const h = hit(o, d, 0.40);
        row.push(`${t} ${h ? mm(h.distance + 0.001) + 'mm(' + (h.object.name || '?') + ')' : '>400'}`);
      });
      out.push(`  y=${f(y)}  ${row.join('  ')}`);
    });

    out.push('');
    out.push('=== 固定台板面高程（盒四周下射线）===');
    [[cx, cz], [boxBB.min.x - 0.02, cz], [boxBB.max.x + 0.02, cz], [cx, boxBB.min.z - 0.02], [cx, boxBB.max.z + 0.02]].forEach(([x, z], i) => {
      const h = hit(new T.Vector3(x, 2.60, z), down, 1.0);
      out.push(`  ${['盒心', '盒左', '盒右', '盒前', '盒后'][i]} (${f(x, 3)}, ${f(z, 3)}) → ${h ? f(2.60 - h.distance) + ' (' + (h.object.name || '?') + ')' : '无'}`);
    });

    // ── 传送带 ──
    out.push('');
    out.push('=== 传送带 ===');
    const B = v.belt;
    out.push(`belt zStart=${f(B.zStart, 3)} zEnd=${f(B.zEnd, 3)} travel=${f(B.travel, 3)} speed=${f(B.speed, 3)} paused=${B.paused} groups=${B.groups ? B.groups.length : '-'}`);
    out.push(`BELT_POS 参考 = (0.961, 2.0673, 0.760)  SEAT.BELT=2.0088`);
    if (B.groups && B.groups.length) {
      const gb = new T.Box3();
      B.groups.forEach(gr => { (gr.children || [gr]).forEach(c => { if (c.isMesh) gb.expandByObject(c); }); });
      out.push(fmt('带面料块合计', gb));
    }
    const bx = 0.961, bz = 0.760;
    const hb = hit(new T.Vector3(bx, 2.60, bz), down, 1.0);
    out.push(`落件点 (${bx}, ${bz}) 下射线 → 带面 ${hb ? f(2.60 - hb.distance) : '无'} (${hb && hb.object ? hb.object.name : '?'})`);
    out.push('带面在落点四周的高程：');
    [[0, 0], [-0.10, 0], [0.10, 0], [0, -0.10], [0, 0.10], [-0.15, 0], [0.15, 0], [0, -0.15], [0, 0.15]].forEach(([dx, dz]) => {
      const h = hit(new T.Vector3(bx + dx, 2.60, bz + dz), down, 1.0);
      out.push(`  (${f(bx + dx)}, ${f(bz + dz)}) → ${h ? f(2.60 - h.distance) : '无'}`);
    });
    out.push('落点上方净空（从 2.20 往上）：');
    [0, 0.06, 0.12].forEach(dy => {
      const h = hit(new T.Vector3(bx, 2.20 + dy, bz), up, 1.4);
      out.push(`  从 ${f(2.20 + dy)} → ${h ? f(2.20 + dy + h.distance) + ' (' + (h.object.name || '?') + ')' : '通透到 ' + f(2.20 + dy + 1.4)}`);
    });

    // ── 替身夹爪几何 ──
    out.push('');
    out.push('=== 替身夹爪（挂上法兰）===');
    fa.setToolMounted(true); fa.setGripMounted(true);
    v.scene.updateMatrixWorld(true);
    const sc = Math.abs(fa.tool.getWorldScale(new T.Vector3()).x) || 1;
    const w = fa.jawWorld;
    out.push(`tool 世界 scale=${f(sc)}  jawWorld=${JSON.stringify(w)}  jawPadInner=${f(fa.jawPadInner)}`);
    const setGrip = gr => {
      const target = w.closed + (w.open - w.closed) * (1 - gr);
      const x = target / sc - fa.jawPadInner;
      (fa.jaws || []).forEach(j => { j.jaw.position.x = j.s * x; });
      fa.tool.updateMatrixWorld(true);
    };
    // 先确定 jaws 结构
    out.push(`jaws 结构: ${fa.jaws ? fa.jaws.length + ' 项，s=' + fa.jaws.map(j => j.s).join(',') + '，name=' + fa.jaws.map(j => j.jaw.name).join(',') : 'null'}`);
    [0, 0.1, 0.172, 0.5, 1].forEach(gr => {
      setGrip(gr);
      const jP = bb(v.scene.getObjectByName('FLOW_TOOL_JAWP'));
      const jN = bb(v.scene.getObjectByName('FLOW_TOOL_JAWN'));
      out.push(`  grip=${gr}: 两爪内距 ${mm(jP.min.x - jN.max.x)} mm  外廓 ${mm(jP.max.x - jN.min.x)} mm  爪 y ${f(jP.min.y)}~${f(jP.max.y)}`);
    });
    // grip=0 时与「爪口（gripPoint）」的竖向关系
    setGrip(0);
    v.scene.updateMatrixWorld(true);
    const gp = fa.gripPoint();
    const jP0 = bb(v.scene.getObjectByName('FLOW_TOOL_JAWP'));
    const toolBB = bb(fa.tool);
    out.push(`gripPoint = (${f(gp.x)}, ${f(gp.y)}, ${f(gp.z)})`);
    out.push(`grip=0 爪底 − gripPoint = ${mm(jP0.min.y - gp.y)} mm   爪顶 − gripPoint = ${mm(jP0.max.y - gp.y)} mm`);
    out.push(`tool 整体 y ${f(toolBB.min.y)}~${f(toolBB.max.y)}（tool 底 − gripPoint = ${mm(toolBB.min.y - gp.y)}）`);

    return out.join('\n');
  });
  console.log(L);
  await b.close(); server.close();
})();
