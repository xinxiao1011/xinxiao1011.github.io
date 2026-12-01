// 第 103 轮：三色灯增高后 —— 八条流程全程逐帧复核手臂与灯体的最小间隙
// 判据：把灯按高度分成四段给半径（法兰 55 / 底座 41 / 立柱 10 / 灯头 32 mm），
//       对手臂表面点算 clearance = 水平距灯轴 − 该高度的灯半径；<0 就是穿模。
// node tools/qa/_lamp103_flow.js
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
  await new Promise(r => server.listen(9325, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9325/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin, a = tw.flowAction;
    const r3 = n => +n.toFixed(3), r4 = n => +n.toFixed(4);
    const LX = -0.6019, LZ = -2.0842;
    const MM = 0.00238555;
    // 灯体各段 [y0, y1, 半径(世界)]
    const PROF = [
      [1.6502, 1.7218, 55 * MM],
      [1.7027, 1.7600, 41 * MM],
      [1.6550, 2.6568, 10 * MM],
      [2.6521, 3.0290, 32 * MM],
    ];
    const radAt = (y) => {
      let r = 0;
      for (const p of PROF) if (y >= p[0] && y <= p[1] && p[2] > r) r = p[2];
      return r;
    };
    const armMeshes = [];
    tw.root.traverse(o => { if (o.isMesh && o.visible && tw.armParts.includes(o.name)) armMeshes.push(o); });
    const v = new THREE.Vector3();

    const measure = (full) => {
      let best = 1e9, by = 0;
      for (const m of armMeshes) {
        const pos = m.geometry.attributes.position; if (!pos) continue;
        const st = full ? 1 : Math.max(1, Math.floor(pos.count / 70));
        for (let i = 0; i < pos.count; i += st) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          const c = Math.hypot(v.x - LX, v.z - LZ) - radAt(v.y);
          if (c < best) { best = c; by = v.y; }
        }
      }
      return { c: best, y: by };
    };

    a.reset();
    a.trigger();
    const perStage = {};
    let guard = 0, lastStage = -1, lastSeg = -1;
    let worst = { c: 1e9 };
    let frames = 0;
    while (a.active && guard < 200000) {
      a.update(1 / 60);
      guard++; frames++;
      if (a.stage !== lastStage || a.seg !== lastSeg) { lastStage = a.stage; lastSeg = a.seg; }
      // 每 3 帧量一次（粗），靠近时补一次全分辨率
      if (frames % 3 === 0) {
        const m = measure(false);
        const key = 'S' + (a.stage + 1);
        if (!perStage[key] || m.c < perStage[key].c) perStage[key] = { c: +m.c.toFixed(4), y: r4(m.y), seg: a.seg };
        if (m.c < worst.c) worst = { c: +m.c.toFixed(4), y: r4(m.y), stage: a.stage + 1, seg: a.seg };
      }
    }
    const fin = measure(true);

    // 灯顶上方有没有别的东西（龙门横梁 / 传送带）—— 检查是否有非灯的网格伸进 y 2.39~3.10 的灯柱包围盒
    const box = new THREE.Box3(new THREE.Vector3(-0.75, 2.38, -2.23), new THREE.Vector3(-0.45, 3.10, -1.94));
    const hits = [];
    tw.scene.traverse(o => {
      if (!o.isMesh) return;
      if (!/^BATCH_|^工作台_|^补_/.test(o.name || '')) return;
      const bb = new THREE.Box3().setFromObject(o);
      if (bb.intersectsBox(box)) hits.push({ n: o.name, x: [+bb.min.x.toFixed(3), +bb.max.x.toFixed(3)], y: [+bb.min.y.toFixed(3), +bb.max.y.toFixed(3)], z: [+bb.min.z.toFixed(3), +bb.max.z.toFixed(3)] });
    });

    a.reset();
    return {
      frames, guard, activeAtEnd: a.active,
      lampDrop: tw.lampDrop,
      minClearance: { c: r4(worst.c), mm: Math.round(worst.c / MM), y: worst.y, stage: worst.stage, seg: worst.seg },
      finalFullRes: { c: r4(fin.c), mm: Math.round(fin.c / MM), y: r4(fin.y) },
      perStage,
      intruders: hits.slice(0, 12), intruderCount: hits.length,
    };
  });
  console.log(JSON.stringify(out, null, 1));
  if (errs.length) console.log('--- errs ---\n' + errs.join('\n'));
  await b.close(); server.close();
})();
