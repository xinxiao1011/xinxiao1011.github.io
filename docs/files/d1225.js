// 量「替身夹爪（FLOW_TOOL）」实挂到法兰上、夹散热器时的真实几何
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
  await new Promise(r => server.listen(9269, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9269/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const mm = n => +(n * 1000).toFixed(2);
    const f = (n, d = 4) => +n.toFixed(d);
    const bb = o => new T.Box3().setFromObject(o);

    // 跑到流程六「夹住散热器」之后
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 12000) {
      const s = fa.state();
      if (s.stage === 5 && s.seg === 7 && s.local > 0.2) break;
      fa.update(0.02);
    }
    const st = fa.state();
    out.push(`到位 stage=${st.stage} seg=${st.seg} toolHeld=${fa.toolHeld} gripMounted=${fa.gripMounted} 件底=${f(fa.heat.position.y)}`);

    v.scene.updateMatrixWorld(true);
    const toolBB = bb(fa.tool);
    const jP = bb(v.scene.getObjectByName('FLOW_TOOL_JAWP'));
    const jN = bb(v.scene.getObjectByName('FLOW_TOOL_JAWN'));
    const hsBB = bb(fa.heatSink);
    out.push(`替身夹爪 bbox y ${f(toolBB.min.y)}~${f(toolBB.max.y)}  x ${f(toolBB.min.x)}~${f(toolBB.max.x)}`);
    out.push(`右爪 JAWP x ${f(jP.min.x)}~${f(jP.max.x)}  y ${f(jP.min.y)}~${f(jP.max.y)}  z ${f(jP.min.z)}~${f(jP.max.z)}`);
    out.push(`左爪 JAWN x ${f(jN.min.x)}~${f(jN.max.x)}  y ${f(jN.min.y)}~${f(jN.max.y)}`);
    out.push(`两爪内距 ${mm(jP.min.x - jN.max.x)} mm   爪外廓 ${mm(jP.max.x - jN.min.x)} mm`);
    out.push(`散热器 bbox x ${f(hsBB.min.x)}~${f(hsBB.max.x)} y ${f(hsBB.min.y)}~${f(hsBB.max.y)} z ${f(hsBB.min.z)}~${f(hsBB.max.z)}`);
    const ix = Math.min(jP.max.x, hsBB.max.x) - Math.max(jP.min.x, hsBB.min.x);
    const iy = Math.min(jP.max.y, hsBB.max.y) - Math.max(jP.min.y, hsBB.min.y);
    out.push(`右爪×件 x 重叠 ${mm(ix)} mm  y 重叠 ${mm(iy)} mm`);
    out.push(`爪底 − 件底 ${mm(Math.min(jP.min.y, jN.min.y) - hsBB.min.y)} mm`);
    out.push(`toolGrip=${f(fa.toolGrip)}  grip 值域 ${JSON.stringify(fa.jawWorld)}`);
    // 可见件
    out.push(`可见：GLB爪头=${v.root.getObjectByName('补_夹爪_爪头1').visible} 替身=${fa.tool.visible}`);
    return out;
  });
  console.log(L.join('\n'));
  await b.close(); server.close();
})();
