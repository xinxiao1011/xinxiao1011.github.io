/**
 * 第 140 轮 c：爪片内侧面 × 高度 的真实剖面（射线，不信顶点采样）
 * ————————————————————————————————————————————————————————
 * 在流程九夹取位（seg 5，盒子在碰撞块里），从盒心沿 ±x 向外打水平射线，
 * 只与两片白爪求交 → 得到每个高度上爪片内侧面的位置。
 * 同时沿 ±x 量盒身在该高度的真实半宽（用盒子的世界包围盒按高度切片）。
 * 输出：需要多大的开口才既不悬空、又不压穿盒盖。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9678;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d);
  });
});

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1200, height: 800 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3200));

  /* 先推进到 seg 5 末尾（夹紧位），再逐值扫开口 */
  await pg.evaluate(() => {
    const fa = window.__twin.flowAction; fa.trigger();
    for (let i = 0; i < 40000; i++) {
      fa.update(1 / 60);
      if (fa.stage === 8 && fa.seg === 5 && (fa.state().local || 0) > 0.98) break;
      if (fa.stage > 8 || !fa.active) break;
    }
  });

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, arm = v.unloadArm, fa = v.flowAction;
    const pads = arm.jawParts.map(p => p.m);
    const box = fa.box;
    const boxC = new T.Box3().setFromObject(box).getCenter(new T.Vector3());
    const ray = new T.Raycaster();
    ray.far = 0.5;

    const scanPads = (mm) => {
      arm.setJaw(mm); arm.group.updateMatrixWorld(true);
      const res = [];
      for (let y = 2.030; y <= 2.155; y += 0.0025) {
        const o = new T.Vector3(boxC.x, y, boxC.z);
        const hits = [];
        for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          ray.set(o, new T.Vector3(dir[0], 0, dir[1]).normalize());
          const hs = ray.intersectObjects(pads, false);
          hits.push(hs.length ? hs[0].distance : null);
        }
        res.push({ y: +y.toFixed(4), xp: hits[0], xm: hits[1], zp: hits[2], zm: hits[3] });
      }
      return res;
    };

    /* 盒子按高度的半宽（沿 x 与 z 分别量，用顶点，盒子是方盒够用） */
    const boxProfile = [];
    const meshes = []; box.traverse(o => { if (o.isMesh) meshes.push(o); });
    const p = new T.Vector3();
    for (let y = 2.030; y <= 2.155; y += 0.0025) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, n = 0;
      for (const m of meshes) {
        const pa = m.geometry.attributes.position; m.updateMatrixWorld(true);
        for (let i = 0; i < pa.count; i++) {
          p.fromBufferAttribute(pa, i); m.localToWorld(p);
          if (p.y >= y - 0.003 && p.y < y + 0.003) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); n++; }
        }
      }
      boxProfile.push({ y: +y.toFixed(4), wx: n ? +(x1 - x0).toFixed(4) : null, wz: n ? +(z1 - z0).toFixed(4) : null, n });
    }

    const at = (mm) => scanPads(mm).map((r, i) => {
      const bp = boxProfile[i];
      // 开口 = 两侧爪内侧面间距（只算有命中的方向）
      const gapX = (r.xp != null && r.xm != null) ? (r.xp + r.xm) * 1000 : null;
      const gapZ = (r.zp != null && r.zm != null) ? (r.zp + r.zm) * 1000 : null;
      return { y: r.y, gapX: gapX && +gapX.toFixed(1), gapZ: gapZ && +gapZ.toFixed(1), boxWx: bp.wx && +(bp.wx * 1000).toFixed(1), boxWz: bp.wz && +(bp.wz * 1000).toFixed(1) };
    });

    const r140 = at(10.88);
    const r108 = at(4.15);
    const r91 = at(0.62);
    arm.setJaw(4.15); arm.group.updateMatrixWorld(true);
    return { boxC: boxC.toArray().map(x => +x.toFixed(4)), r140, r108, r91 };
  });

  console.log('盒心', out.boxC);
  const line = (tag, rows) => {
    console.log('\n=== ' + tag + ' ===');
    console.log('   y     开口X   盒宽X   开口Z   盒宽Z');
    for (const r of rows) {
      if (r.gapX == null && r.gapZ == null) continue;
      console.log(`  ${r.y.toFixed(3)}  ${String(r.gapX).padStart(6)}  ${String(r.boxWx).padStart(6)}  ${String(r.gapZ).padStart(6)}  ${String(r.boxWz).padStart(6)}`);
    }
  };
  line('张开 jaw=10.88', out.r140);
  line('夹紧 jaw=4.15（现值）', out.r108);
  line('夹紧 jaw=0.62（贴盒身）', out.r91);
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
