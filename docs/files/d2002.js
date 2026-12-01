// 夹爪归位数值核验：终态夹爪替身 vs 初始原位夹爪（逐面误差）+ 二轮一致性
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
  await new Promise(r => server.listen(9249, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 820 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9249/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1400);

  const r = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, f = n => +n.toFixed(4);
    const bbOf = o => { const b = new T.Box3().setFromObject(o); return [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map(f); };
    v.scene.updateMatrixWorld(true);

    // 1) 初始原位夹爪（场景里真实那只，未托管时）
    const originGrip = v.meshes.find(m => m.name === '补_夹爪' || m.name === '夹爪' || (m.name && m.name.indexOf('夹爪') === 0));
    const homeBB = bbOf(fa.tool);                 // 托管前 = 原位
    const homeWorld = new T.Vector3(); fa.tool.getWorldPosition(homeWorld);

    // 2) 跑完整流程
    if (fa.active) fa.stop();
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g < 30000) { fa.update(0.02); g++; }
    const round1 = { elapsed: +fa.elapsed.toFixed(2), active: fa.active, cycles: fa.cycles };
    v.scene.updateMatrixWorld(true);
    const endBB = bbOf(fa.tool);
    const endWorld = new T.Vector3(); fa.tool.getWorldPosition(endWorld);
    const endPos = fa.tool.position.toArray().map(f);
    const endRot = [fa.tool.rotation.x, fa.tool.rotation.y, fa.tool.rotation.z].map(f);
    const endParent = fa.tool.parent ? fa.tool.parent.name : null;

    // 3) 复位 → 再跑一轮
    fa.reset();
    fa.trigger();
    g = 0;
    while (fa.active && g < 30000) { fa.update(0.02); g++; }
    const round2 = { elapsed: +fa.elapsed.toFixed(2), active: fa.active };
    v.scene.updateMatrixWorld(true);
    const end2BB = bbOf(fa.tool);
    const heat2 = fa.heat.position.toArray().map(f);
    const heatBB2 = bbOf(fa.heat);

    const d = (a, c) => a.map((x, i) => Math.abs(x - c[i]));

    return {
      originName: originGrip ? originGrip.name : null,
      homeBB, endBB, delta: d(homeBB, endBB).map(x => +(x * 1000).toFixed(2)),
      homeWorld: homeWorld.toArray().map(f), endWorld: endWorld.toArray().map(f),
      endPos, endRot, endParent,
      round1, round2,
      heat2, heatBB2,
      sinkHomeBB: fa.heatSink ? bbOf(fa.heatSink) : null,
      toolHeldByArm: !!(fa.tool.parent && /^RIG_/.test(fa.tool.parent.name || '')),
    };
  });
  console.log('原夹爪: ' + r.originName);
  console.log('原位 BB  : ' + JSON.stringify(r.homeBB));
  console.log('终态 BB  : ' + JSON.stringify(r.endBB));
  console.log('逐面误差(mm): ' + JSON.stringify(r.delta) + '  max=' + Math.max(...r.delta));
  console.log('中心 原位→终态: ' + JSON.stringify(r.homeWorld) + ' → ' + JSON.stringify(r.endWorld));
  console.log('替身局部 pos/rot/parent: ' + JSON.stringify(r.endPos) + ' / ' + JSON.stringify(r.endRot) + ' / ' + r.endParent + '  挂手臂=' + r.toolHeldByArm);
  console.log('第一轮 ' + JSON.stringify(r.round1) + '  第二轮 ' + JSON.stringify(r.round2));
  console.log('二轮终态 散热器 pos=' + JSON.stringify(r.heat2) + ' bb=' + JSON.stringify(r.heatBB2));
  console.log('工装10 原位 bb=' + JSON.stringify(r.sinkHomeBB));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
