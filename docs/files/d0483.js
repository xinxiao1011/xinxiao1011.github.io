// 流程五穿模检测：逐帧量「吸嘴面 vs 散热器顶」「散热器底 vs 芯片顶/胶顶」三组高度关系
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
  await new Promise(r => server.listen(9259, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9259/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const r = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, f = n => +n.toFixed(5);
    const bb = o => new T.Box3().setFromObject(o);
    fa.reset(); fa.trigger();

    // 快进到流程五
    let g = 0;
    while (fa.active && fa.stage < 4 && g < 40000) { fa.update(0.02); g++; }

    let frames = 0, worst = { cup: 9, heatChip: 9, heatGlue: 9 }, bad = 0, log = [];
    while (fa.active && fa.stage === 4 && g < 60000) {
      fa.update(0.02); g++;
      frames++;
      v.scene.updateMatrixWorld(true);
      const vp = fa.vacPoint();
      const face = vp.y;
      const hb = bb(fa.heatSink);
      const cb = bb(fa.chip);            // 芯片 + 胶
      if (!fa.vacHeld) continue;         // 吸盘还没上法兰时不算
      const above = Math.abs(vp.x - 0.533) < 0.03 && Math.abs(vp.z + 0.122) < 0.03;
      const cupGap = above ? face - hb.max.y : 9;   // 吸嘴面 减 散热器顶（≥0；不在件正上方时不参与）
      const heatChip = hb.min.y - 2.01720;       // 散热器底 减 芯片顶（≥0）
      const heatGlue = hb.min.y - cb.max.y;      // 散热器底 减 胶顶（≥0）
      if (cupGap < worst.cup) worst.cup = cupGap;
      if (hb.min.y < 2.0200) {
        if (heatChip < worst.heatChip) worst.heatChip = heatChip;
        if (heatGlue < worst.heatGlue) worst.heatGlue = heatGlue;
      }
      if ((above && cupGap < -0.0005) || heatChip < -0.0005 || heatGlue < -0.0005) bad++;
      if (frames % 90 === 0) log.push(`t=${f(fa.elapsed)} face=${f(face)} 件顶=${f(hb.max.y)} 件底=${f(hb.min.y)} 胶顶=${f(cb.max.y)}`);
    }
    const L = [];
    L.push(`流程五帧数=${frames}  违规帧=${bad}`);
    L.push(`最小间隙：吸嘴-件顶 ${f(worst.cup * 1000)} mm ｜ 件底-芯片顶 ${f(worst.heatChip * 1000)} mm ｜ 件底-胶顶 ${f(worst.heatGlue * 1000)} mm`);
    log.forEach(l => L.push('  ' + l));
    L.push(`结束 stage=${fa.stage} seg=${fa.seg} press=${f(fa.bondPress)} 件底=${f(fa.heat.position.y)} vacHeld=${fa.vacHeld}`);
    return L.join('\n');
  });
  console.log(r);
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
