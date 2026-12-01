// 流程八穿模检测：盒子/盒盖/盒内散热器+芯片/夹爪 逐帧 vs 静态场景 + 关键间隙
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
  await new Promise(r => server.listen(9313, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 820 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9313/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = (n, d = 5) => (n == null ? 'null' : +n.toFixed(d));
    const mm = n => (n == null ? 'null' : +(n * 1000).toFixed(2));
    const bb = o => new T.Box3().setFromObject(o);

    const FX = 0.4165, FZ = 0.1233;          // 固定台盒心
    const PLATE = 2.0100;                     // 固定台板面
    const BELT_TOP = 2.0088;                  // 带面
    const BOXW = 0.10976, LIDW = 0.10856;

    /* ---------- 静态候选（小件，排除 FLOW_/RIG_/BATCH_） ---------- */
    const region = new T.Box3(new T.Vector3(-0.60, 1.60, -0.60), new T.Vector3(1.25, 2.80, 1.10));
    const statics = [];
    const skipAnc = o => {
      let p = o;
      while (p) {
        if (/^RIG_J/.test(p.name || '')) return true;
        if (/^FLOW_/.test(p.name || '')) return true;
        p = p.parent;
      }
      return false;
    };
    v.scene.updateMatrixWorld(true);
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (/^BATCH_/.test(o.name || '')) return;
      if (skipAnc(o)) return;
      const bx = bb(o);
      if (!bx.intersectsBox(region)) return;
      const sz = bx.getSize(new T.Vector3());
      if (Math.max(sz.x, sz.y, sz.z) > 0.35) return;
      statics.push({ name: o.name || o.type, bx });
    });
    L.push(`静态候选 ${statics.length} 个（区域 x −0.6~1.25 / y 1.6~2.8 / z −0.6~1.1）`);

    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && fa.stage < 7 && g < 120000) { fa.update(0.02); g++; }
    L.push(`进入流程八 elapsed=${f(fa.elapsed, 2)}s stage=${fa.stage} seg=${fa.seg}`);

    const worst = {
      jawInner: 9, jawLid: 9, boxPlate: 9, boxBelt: 9, boxPlateAt: '', boxBeltAt: '',
      palmLid: 9, palmLidAt: '',
    };
    // 掌 = FLOW_TOOL 直挂子件里体积最大的那只 mesh（90×32×90）
    let palmMesh = null;
    for (const c of fa.tool.children) {
      if (!c.isMesh) continue;
      if (!palmMesh) { palmMesh = c; continue; }
      const a = new T.Box3().setFromObject(palmMesh).getSize(new T.Vector3());
      const bsz = new T.Box3().setFromObject(c).getSize(new T.Vector3());
      if (bsz.x * bsz.y * bsz.z > a.x * a.y * a.z) palmMesh = c;
    }
    L.push(`掌 mesh = ${palmMesh ? (palmMesh.name || '(无名)') : '未找到'}`);
    const badHits = new Map();
    let frames = 0, hits = 0;
    const trace = [];

    while (fa.active && fa.stage === 7 && g < 160000) {
      fa.update(0.02); g++;
      frames++;
      if (frames % 3) continue;
      v.scene.updateMatrixWorld(true);

      const seg = fa.seg;
      const bx = bb(fa.box), lb = bb(fa.lid);
      const jP = v.scene.getObjectByName('FLOW_TOOL_JAWP');
      const jN = v.scene.getObjectByName('FLOW_TOOL_JAWN');
      const jbP = jP ? bb(jP) : null, jbN = jN ? bb(jN) : null;

      // ① 爪内距 vs 盒宽（只在「爪的竖向范围与盒体有重叠」时看）
      // 只在「正对盒子下降（seg<=6，还没夹住）」或「已夹住搬运」这两个窗口里量
      // 再要求「爪口中心已对正盒心」—— 否则搬运途中的远距离帧会给出假值
      const jcx = jbP && jbN ? (jbP.min.x + jbP.max.x + jbN.min.x + jbN.max.x) / 4 : 9;
      const jcz = jbP && jbN ? (jbP.min.z + jbP.max.z + jbN.min.z + jbN.max.z) / 4 : 9;
      const bxc = (bx.min.x + bx.max.x) / 2, bzc = (bx.min.z + bx.max.z) / 2;
      const aligned = Math.abs(jcx - bxc) < 0.015 && Math.abs(jcz - bzc) < 0.015;
      const inGraspWin = ((!fa.heldBox8 && seg <= 6) || fa.heldBox8) && aligned;
      if (jbP && jbN && inGraspWin) {
        const yOv = Math.min(jbP.max.y, bx.max.y) - Math.max(jbP.min.y, bx.min.y);
        if (yOv > 0.001) {
          const gap = Math.min(jbP.min.x - bx.max.x, bx.min.x - jbN.max.x);
          if (gap < worst.jawInner) { worst.jawInner = gap; worst.jawInnerAt = `seg=${seg} t=${f(fa.elapsed, 2)} grip=${f(fa.toolGrip, 2)}`; }
        }
        // ② 爪**内侧面** vs 盒盖外侧面：爪是从盒子外侧夹的，爪片要贴着盒盖外侧往下走，
        //    所以真正的判据是「爪内面 − 盖外侧面」（竖向范围与盖有重叠时才看）
        const zOv = Math.min(jbP.max.z, lb.max.z) - Math.max(jbP.min.z, lb.min.z);
        const yOv2 = Math.min(jbP.max.y, lb.max.y) - Math.max(jbP.min.y, lb.min.y);
        if (zOv > 0.001 && yOv2 > -0.002) {
          const gapL = Math.min(jbP.min.x - lb.max.x, lb.min.x - jbN.max.x);
          if (gapL < worst.jawLid) { worst.jawLid = gapL; worst.jawLidAt = `seg=${seg} t=${f(fa.elapsed, 2)} grip=${f(fa.toolGrip, 2)}`; }
        }
      }

      // ③ 掌底 vs 盖顶（掌是一块 90×90 的方块，挂在盒子上方，压低就顶盖）
      if (palmMesh) {
        const pb = bb(palmMesh);
        const xOv3 = Math.min(pb.max.x, lb.max.x) - Math.max(pb.min.x, lb.min.x);
        const zOv3 = Math.min(pb.max.z, lb.max.z) - Math.max(pb.min.z, lb.min.z);
        if (xOv3 > 0.001 && zOv3 > 0.001) {
          const gP = pb.min.y - lb.max.y;
          if (gP < worst.palmLid) { worst.palmLid = gP; worst.palmLidAt = `seg=${seg} t=${f(fa.elapsed, 2)}`; }
        }
      }

      // ④ 盒底 vs 固定台板面（还没抬起时）
      if (!fa.heldBox8 && Math.abs(bx.min.x + bx.max.x) / 2 < FX + 0.012) {
        const gp2 = bx.min.y - PLATE;
        if (gp2 < worst.boxPlate) { worst.boxPlate = gp2; worst.boxPlateAt = `seg=${seg} t=${f(fa.elapsed, 2)}`; }
      }
      // ④ 盒底 vs 带面（到带面上方时）
      if (Math.abs((bx.min.x + bx.max.x) / 2 - 0.961) < 0.01 && Math.abs((bx.min.z + bx.max.z) / 2 - 0.760) < 0.01) {
        const gp3 = bx.min.y - BELT_TOP;
        if (gp3 < worst.boxBelt) { worst.boxBelt = gp3; worst.boxBeltAt = `seg=${seg} t=${f(fa.elapsed, 2)}`; }
      }

      // ⑤ bbox 干涉扫描
      const movers = [];
      movers.push({ tag: '盒', bx });
      if (fa.lid.visible) movers.push({ tag: '盒盖', bx: lb });
      movers.push({ tag: '散热器', bx: bb(fa.heat) });
      movers.push({ tag: '芯片', bx: bb(fa.chip) });
      if (jbP) movers.push({ tag: '爪P', bx: jbP });
      if (jbN) movers.push({ tag: '爪N', bx: jbN });

      for (const m of movers) {
        for (const st of statics) {
          if (!m.bx.intersectsBox(st.bx)) continue;
          const ix = Math.min(m.bx.max.x, st.bx.max.x) - Math.max(m.bx.min.x, st.bx.min.x);
          const iy = Math.min(m.bx.max.y, st.bx.max.y) - Math.max(m.bx.min.y, st.bx.min.y);
          const iz = Math.min(m.bx.max.z, st.bx.max.z) - Math.max(m.bx.min.z, st.bx.min.z);
          if (ix <= 0 || iy <= 0 || iz <= 0) continue;
          const d = Math.min(ix, iy, iz);
          if (d < 0.0006) continue;
          hits++;
          const key = m.tag + ' × ' + st.name;
          const cur = badHits.get(key);
          const rec = { ix, iy, iz, seg, t: fa.elapsed, mb: m.bx, sb: st.bx };
          if (!cur) badHits.set(key, { n: 1, depth: d, best: rec });
          else { cur.n++; if (d > cur.depth) { cur.depth = d; cur.best = rec; } }
        }
      }
      if (frames % 100 === 3) trace.push(`t=${f(fa.elapsed, 1)} seg=${seg} 盒=(${f(bx.min.x + bx.max.x, 3) / 2 || 0},${f(bx.min.y, 4)},${f(bx.min.z + bx.max.z, 3) / 2 || 0}) 盒底=${f(bx.min.y, 4)} 盖底=${f(lb.min.y, 4)} 爪底=${jbP ? f(jbP.min.y, 4) : '-'} held=${fa.heldBox8} grip=${f(fa.toolGrip, 2)}`);
    }

    L.push(`流程八检查帧=${frames}（每 3 帧）  干涉帧次=${hits}`);
    L.push('');
    L.push('—— 关键间隙（负值=穿模） ——');
    L.push(`爪内距 − 盒宽              ${mm(worst.jawInner)} mm（要求 >0；盒宽 109.76）  最紧帧 ${worst.jawInnerAt || '-'}`);
    L.push(`爪内面 − 盖外侧面          ${mm(worst.jawLid)} mm（要求 >0）  最紧帧 ${worst.jawLidAt || '-'}`);
    L.push(`掌底 − 盖顶                ${mm(worst.palmLid)} mm（要求 >0，掌 90×90 挂在盒子上方）  最紧帧 ${worst.palmLidAt || '-'}`);
    L.push(`盒底 − 固定台板面(2.0100)  ${mm(worst.boxPlate)} mm  最紧帧 ${worst.boxPlateAt || '-'}`);
    L.push(`盒底 − 传送带面(2.0088)    ${mm(worst.boxBelt)} mm  最紧帧 ${worst.boxBeltAt || '-'}`);
    L.push('');
    L.push('—— bbox 干涉（>0.6 mm） ——');
    if (!badHits.size) L.push('无');
    let i2 = 0;
    for (const [k, d] of [...badHits.entries()].sort((a, c) => c[1].depth - a[1].depth)) {
      const r = d.best;
      L.push(`  ${k}  最深 ${mm(d.depth)} mm  帧次=${d.n}  首次 seg=${r.seg} t=${f(r.t, 1)}s`);
      L.push(`      重叠 x=${mm(r.ix)} y=${mm(r.iy)} z=${mm(r.iz)} mm`);
      L.push(`      动件 x ${f(r.mb.min.x)}~${f(r.mb.max.x)} y ${f(r.mb.min.y)}~${f(r.mb.max.y)} z ${f(r.mb.min.z)}~${f(r.mb.max.z)}`);
      L.push(`      静件 x ${f(r.sb.min.x)}~${f(r.sb.max.x)} y ${f(r.sb.min.y)}~${f(r.sb.max.y)} z ${f(r.sb.min.z)}~${f(r.sb.max.z)}`);
      if (++i2 > 12) { L.push('  …'); break; }
    }
    L.push('');
    trace.forEach(t => L.push('  ' + t));
    return L.join('\n');
  });

  console.log(out);
  if (errs.length) console.log('\nERR ' + errs.slice(0, 6).join('\n'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
