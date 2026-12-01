/**
 * 第 136 轮 verify：流程一落位复核。
 *   ① 落位后盒子的真实包围盒 / 世界偏航 / 盒底高度；
 *   ② 「搬运→放入→松爪」这三段里盒子（以及爪）逐帧的**横向漂移**，
 *      换算成到两块定位块的真实间隙（右侧 x = 0.4609、后侧 z = 0.3735，块顶 2.0577）；
 *   ③ 盒底最低点是否低于台面 2.0100（陷坑）；
 *   ④ 整条流程跑完，盒子是否仍钉在 FIX_POS。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9575;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream',
};
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1400, height: 900, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const HALF = 0.05488, WALLX = 0.46088, WALLZ = 0.37350, FLOOR = 2.01000, BLOCKTOP = 2.05770;
    const L = [];
    fa.trigger();
    let frames = 0, track = [];
    let minGapX = 9, minGapZ = 9, minBot = 9, maxDrift = 0;
    while (frames < 4000 && !(fa.stage === 0 && fa.seg >= 14)) {
      const before = fa.seg;
      fa.update(1 / 60); frames++;
      const p = fa.box.position;
      if (fa.held && p.y < 2.40) {                 // 只在「已夹住且接近台面」时记轨迹
        const gapX = WALLX - (p.x + HALF);
        const gapZ = WALLZ - (p.z + HALF);
        minGapX = Math.min(minGapX, gapX);
        minGapZ = Math.min(minGapZ, gapZ);
        minBot = Math.min(minBot, p.y - 0.0585);
        track.push([+frames, +(p.x).toFixed(4), +(p.y).toFixed(4), +(p.z).toFixed(4), +gapX.toFixed(4), +gapZ.toFixed(4)]);
      }
    }
    const bb = new T.Box3().setFromObject(fa.box);
    const s = bb.getSize(new T.Vector3());
    const q = fa.box.getWorldQuaternion(new T.Quaternion());
    const yaw = 2 * Math.atan2(q.y, q.w) * 180 / Math.PI;

    /* 爪（真夹爪）落位时的高度范围：爪底必须高于块顶 2.0577 */
    let jawBot = 9, jawPart = '';
    if (v.gripSeated) {
      v.gripSeated.traverse(o => {
        if (!o.isMesh) return;
        const b2 = new T.Box3().setFromObject(o);
        if (b2.min.y < jawBot) { jawBot = b2.min.y; jawPart = o.name; }
      });
    }

    const last = track.slice(-6);
    const out = {
      frames, seg: fa.seg, stage: fa.stage,
      box: {
        size: [s.x, s.y, s.z].map(n => +n.toFixed(5)),
        min: [bb.min.x, bb.min.y, bb.min.z].map(n => +n.toFixed(5)),
        max: [bb.max.x, bb.max.y, bb.max.z].map(n => +n.toFixed(5)),
        pos: [fa.box.position.x, fa.box.position.y, fa.box.position.z].map(n => +n.toFixed(5)),
        worldYawDeg: +yaw.toFixed(3),
      },
      target: { x: 0.40500, z: 0.31800, boxBottom: FLOOR },
      gaps: {
        toRightBlock_mm: +(minGapX * 1000).toFixed(2),
        toRearBlock_mm: +(minGapZ * 1000).toFixed(2),
        finalRight: +((WALLX - (bb.max.x)) * 1000).toFixed(2),
        finalRear: +((WALLZ - (bb.max.z)) * 1000).toFixed(2),
      },
      minBoxBottomDuringCarry: +minBot.toFixed(5),
      jawBottom: [jawBot === 9 ? null : +jawBot.toFixed(5), jawPart, 'blockTop=' + BLOCKTOP],
      trackTail: last,
    };
    // 跑完整个流程一
    let f2 = frames;
    while (f2 < 12000 && !(fa.stage === 0 && !fa.active)) { fa.update(1 / 60); f2++; }
    out.afterFlow1 = {
      frames: f2, active: fa.active,
      pos: [fa.box.position.x, fa.box.position.y, fa.box.position.z].map(n => +n.toFixed(5)),
    };
    return out;
  });
  console.log(JSON.stringify(res, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
