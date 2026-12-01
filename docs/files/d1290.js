/**
 * 第 140 轮 b：把「白色 L 形包夹指」的真实几何拆开量
 * ——————————————————————————————————————————————
 * ① setJaw(mm) 与「两爪内侧面间距」的准确关系（斜率 / 出厂间隙），逐点扫；
 * ② 每片爪的竖向腿（pad）在开合方向上的位置：靠内还是靠外、厚多少；
 * ③ 竖向腿的高度范围：能夹住盒子多高的一段。
 * 全部在 yaw = 0 下量，世界 AABB 的 z 就是开合方向，读数不受旋转污染。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9673;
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

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, arm = v.unloadArm;
    const G = arm.group;
    G.rotation.y = 0;
    arm.setExt(0);
    arm.setCyl(0);
    G.updateMatrixWorld(true);

    const K = G.scale.x;
    const OZ = G.position.z, OY = G.position.y, OX = G.position.x;

    /* ① 扫 setJaw */
    const sweep = [];
    for (const mm of [0, 1, 2, 3, 4, 4.2, 5, 5.6, 6, 6.5, 7, 8, 9, 10]) {
      arm.setJaw(mm);
      G.updateMatrixWorld(true);
      const bb = arm.jawParts.map(p => new T.Box3().setFromObject(p.m));
      const lo = Math.max(bb[0].max.z, bb[1].max.z) * 0 + Math.max(bb[0].max.z, bb[1].max.z);
      // 两片爪「靠中心的那一面」：一片的 min.z 小、另一片的 max.z 大
      const a = bb.map((x, i) => ({ sign: arm.jawParts[i].sign, minz: x.min.z, maxz: x.max.z }));
      const neg = a.find(x => x.sign < 0), pos = a.find(x => x.sign > 0);
      sweep.push({
        mm,
        gap: +((pos.minz - neg.maxz) * 1000).toFixed(2),        // 内侧面间距 mm
        perSide: +((pos.minz - neg.maxz) / 2 * 1000).toFixed(2),
        minz: +neg.minz.toFixed(5), maxz_neg: +neg.maxz.toFixed(5),
        minz_pos: +pos.minz.toFixed(5), maxz_pos: +pos.maxz.toFixed(5),
      });
    }
    arm.setJaw(0); G.updateMatrixWorld(true);

    /* ② 每片爪的顶板 / 竖腿拆分：按世界 y 分层算 z 范围 */
    const detail = arm.jawParts.map(p => {
      const m = p.m;
      const pos = m.geometry.attributes.position;
      const bb = new T.Box3().setFromObject(m);
      const yBot = bb.min.y, yTop = bb.max.y;
      const band = [];                                        // 每 10 mm 一层，看 z 范围
      for (let y = yBot; y < yTop - 0.001; y += 0.010) {
        let lo = Infinity, hi = -Infinity, n = 0;
        const vv = new T.Vector3();
        for (let i = 0; i < pos.count; i++) {
          vv.fromBufferAttribute(pos, i);
          m.localToWorld(vv);
          if (vv.y >= y - 0.001 && vv.y < y + 0.010) { lo = Math.min(lo, vv.z); hi = Math.max(hi, vv.z); n++; }
        }
        if (n) band.push({ y0: +y.toFixed(3), z: [+lo.toFixed(4), +hi.toFixed(4)], n });
      }
      return {
        name: m.name, sign: p.sign,
        xRange: [+bb.min.x.toFixed(4), +bb.max.x.toFixed(4)],
        yRange: [+yBot.toFixed(4), +yTop.toFixed(4)],
        zRange: [+bb.min.z.toFixed(4), +bb.max.z.toFixed(4)],
        band,
      };
    });

    /* ③ 盒子（流程九夹取位）的真实尺寸：直接用几何算，不用 AABB 投影 */
    return { K, origin: [OX, OY, OZ], sweep, detail };
  });

  console.log(JSON.stringify(out.sweep, null, 0));
  for (const d of out.detail) {
    console.log('\n=== ' + d.name + '  x ' + d.xRange + '  y ' + d.yRange + '  z ' + d.zRange);
    for (const bd of d.band) console.log('   y ' + bd.y0.toFixed(3) + '  z ' + bd.z[0].toFixed(4) + ' .. ' + bd.z[1].toFixed(4));
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
