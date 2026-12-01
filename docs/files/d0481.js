// 流程三穿模检测：逐帧看「阀体相对其正下方实体」是否插入
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9296, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9296/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const L = [], f = n => +n.toFixed(4);
    const vg = fa.valve;
    const isValve = o => { let p = o; while (p) { if (p === vg) return true; p = p.parent; } return false; };
    const rc = new T.Raycaster();
    // 先临时隐藏点胶阀，再从上方竖直下打，取「阀顶以下」的第一个命中：
    // 命中点如高于阀底 → 说明阀底已经埋进该实体（穿模）。
    const probeDown = (x, z, topY) => {
      const was = vg.visible;
      vg.visible = false;
      rc.set(new T.Vector3(x, 3.35, z), new T.Vector3(0, -1, 0));
      const hits = rc.intersectObjects(v.scene.children, true).filter(h => {
        if (!h.object.isMesh) return false;
        if (isValve(h.object)) return false;
        let o = h.object; while (o) { if (!o.visible) return false; o = o.parent; }
        return true;
      });
      vg.visible = was;
      const h = hits.find(k => k.point.y < topY - 0.0005);
      return h ? { y: h.point.y, n: h.object.userData.cn || h.object.name } : null;
    };

    fa.trigger();
    let g = 0, worst = null, bad = 0;
    const samples = [];
    while (fa.active && g < 80000) {
      fa.update(0.01);
      g++;
      // 只检流程三「阀已离位」的阶段
      if (fa.stage !== 2 || !fa.valveHeld) continue;
      if (g % 8) continue;                       // 每 0.08 s 一帧
      // 强制刷新世界矩阵（快进时不渲染）
      v.scene.updateMatrixWorld(true);
      const bb = new T.Box3().setFromObject(vg);
      const tp = fa.valveTip();                       // 用针尖（工具轴末端）的 xz，比 bbox 中心准
      const cx = tp.x, cz = tp.z;
      // 阀在自家座孔上方升降时，针尖本来就插在 Φ23 孔里（模型既定状态），不算穿模
      const nearHome = Math.hypot(cx + 0.684, cz - 0.867) < 0.06 && bb.min.y < 2.21;
      if (nearHome) continue;
      const down = probeDown(cx, cz, bb.min.y + 0.310);
      if (!down) continue;
      const pen = bb.min.y - down.y;             // >0 = 阀底高于下方实体顶面（安全）；<0 = 戳进去了
      samples.push({ seg: fa.seg, y0: f(bb.min.y), floor: f(down.y), n: down.n, pen: f(pen) });
      if (pen < -0.0008 && (!worst || pen < worst.pen)) { worst = { seg: fa.seg, pen: f(pen), floor: down.y, n: down.n, y0: bb.min.y }; }
      if (pen < -0.0008) bad++;
    }
    L.push(`采样 ${samples.length} 帧（流程三），穿刺帧 ${bad}`);
    // 每段取一帧最有代表性的输出
    const bySeg = {};
    for (const s of samples) { if (!bySeg[s.seg]) bySeg[s.seg] = s; }
    for (const k of Object.keys(bySeg).sort((a, b2) => a - b2)) {
      const s = bySeg[k];
      L.push(`  seg ${String(k).padStart(2)}  阀底 ${s.y0}  正下方 ${s.n}@${s.floor}  余量 ${(+s.pen * 1000).toFixed(1)}mm`);
    }
    if (worst) L.push(`!! 最严重: seg ${worst.seg} 阀底 ${f(worst.y0)} 下方 ${worst.n}@${f(worst.floor)} 侵入 ${(worst.pen * 1000).toFixed(1)}mm`);
    else L.push('无穿刺');
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
