// 流程四全链路回归：四段快进 + 关键落位统计 + 截图
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9240, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9240/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1400);

  const r = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, f = n => +n.toFixed(4);
    const bb = o => { const b = new T.Box3().setFromObject(o); return `[${f(b.min.y)}~${f(b.max.y)}]`; };
    const bb3 = o => { const b = new T.Box3().setFromObject(o); return { min: [f(b.min.x), f(b.min.y), f(b.min.z)], max: [f(b.max.x), f(b.max.y), f(b.max.z)] }; };
    const p = new T.Vector3();
    let pageNo = 0;
    // 全程步进，按段记录散热器姿态
    fa.trigger();
    const trace = [];
    let g = 0, lastStage = -1, lastSeg = -1;
    while (fa.active && g < 12000) {
      fa.update(0.02); g++;
      if (fa.stage === 3 && (fa.seg !== lastSeg)) {
        lastSeg = fa.seg;
        if ([4, 5, 6, 7, 8, 10, 11, 14, 16, 18, 21, 23].includes(fa.seg)) {
          const hp = fa.heat.position;
          trace.push({ seg: fa.seg, pos: [f(hp.x), f(hp.y), f(hp.z)], rot: f(fa.heat.rotation.z), held: fa.heldHeat });
        }
      }
    }
    v.scene.updateMatrixWorld(true);
    const st = fa.state();
    // 最终统计
    const vbb3 = bb3(fa.heat);
    // 散热器底面 vs 芯片顶面
    return {
      state: st, steps: g,
      heat: { pos: fa.heat.position.toArray().map(f), rotZ: f(fa.heat.rotation.z), bb: vbb3, vis: fa.heat.visible },
      heatParent: fa.heatSink ? (fa.heatSink.parent && fa.heatSink.parent.name) : null,
      box: bb(fa.box), lid: bb(fa.lid), chip: bb(fa.chip), valve: bb(fa.valve),
      vac: bb(fa.vac), tool: bb(fa.tool),
      trace,
      jetVisible: fa.jet ? fa.jet.visible : null,
      beltPaused: v.belt.paused, beltSpeed: v.belt.speed,
    };
  });
  console.log('全流程: ' + JSON.stringify(r.state));
  console.log('统计: ' + JSON.stringify({
    steps: r.steps, heat: r.heat, heatParent: r.heatParent,
    box: r.box, lid: r.lid, chip: r.chip, valve: r.valve, vac: r.vac, tool: r.tool,
    beltPaused: r.beltPaused, beltSpeed: r.beltSpeed,
  }));
  console.log('散热器轨迹（段:底面中心/倾角）:');
  r.trace.forEach(t => console.log('  seg' + String(t.seg).padStart(2) + ' ' + JSON.stringify(t.pos) + ' rot=' + t.rot + (t.held ? ' [夹持]' : '')));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await pg.screenshot({ path: ROOT + '/_f4_done.png' });
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
