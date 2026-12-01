// 验证第 63 轮修正：流程是否去「第三个盒子（用户视角最右格 x=-0.0802）」夹盒
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9210, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9210/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  // 静止态：盒台上那只盒子在哪
  const idle = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, f = n => (+n).toFixed(4), L = [];
    ['补_盒台盒子_third_盒体', '补_盒台盒子_first_盒体'].forEach(n => {
      const o = v.scene.getObjectByName(n);
      if (!o) { L.push(n + ' 缺失'); return; }
      const bb = new THREE.Box3().setFromObject(o);
      const c = bb.getCenter(new THREE.Vector3());
      L.push('静止盒子 ' + n + ' center=(' + f(c.x) + ',' + f(c.y) + ',' + f(c.z) + ') y[' + f(bb.min.y) + ',' + f(bb.max.y) + '] visible=' + o.visible);
    });
    return L.join('\n');
  });
  console.log('--- 静止态 ---\n' + idle);

  // 启动流程，停在「夹取」那一段
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false);
    v.setAnimationPlaying(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.flowAction.trigger();
  });
  await pg.waitForFunction(() => { const s = window.__twin.flowAction.state(); return s.seg >= 4; }, { timeout: 60000, polling: 50 });
  await new Promise(r => setTimeout(r, 650));

  const grab = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, f = n => (+n).toFixed(4), L = [];
    const fa = v.flowAction, st = fa.state();
    L.push('流程状态 seg=' + st.seg + '/' + st.total + ' local=' + f(st.local));
    const fb = v.scene.getObjectByName('FLOW_BOX');
    const bb = new THREE.Box3().setFromObject(fb);
    const c = bb.getCenter(new THREE.Vector3());
    L.push('FLOW_BOX center=(' + f(c.x) + ',' + f(c.y) + ',' + f(c.z) + ')');
    const g = fa.gripPoint();
    L.push('指尖夹持点=(' + f(g.x) + ',' + f(g.y) + ',' + f(g.z) + ')  与盒心偏差=' + f(g.distanceTo(c)));
    const SLOT = new THREE.Vector3(-0.0802, 0, -1.2356);
    L.push('目标格位 x=−0.0802 → 盒心水平偏差=' + f(Math.hypot(c.x - SLOT.x, c.z - SLOT.z)));
    L.push('另两格距离: x=+0.1107 → ' + f(Math.abs(c.x - 0.1107)) + ' ; x=+0.3004 → ' + f(Math.abs(c.x - 0.3004)));
    L.push('夹取瞬间 第三格盒子 visible=' + (v.scene.getObjectByName('补_盒台盒子_third_盒体') || {}).visible + ' / 第一格盒子 visible=' + (v.scene.getObjectByName('补_盒台盒子_first_盒体') || {}).visible);
    return L.join('\n');
  });
  console.log('--- 夹取瞬间 ---\n' + grab);
  await pg.screenshot({ path: path.join(ROOT, '_checks/flow63_grab.png') });

  // 跑完全程
  await pg.waitForFunction(() => { const s = window.__twin.flowAction.state(); return !s.active; }, { timeout: 90000, polling: 100 });
  await new Promise(r => setTimeout(r, 500));
  const endState = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, f = n => (+n).toFixed(4), L = [];
    const fb = v.scene.getObjectByName('FLOW_BOX');
    const c = new THREE.Box3().setFromObject(fb).getCenter(new THREE.Vector3());
    L.push('结束 FLOW_BOX center=(' + f(c.x) + ',' + f(c.y) + ',' + f(c.z) + ')');
    L.push('固定台目标 (0.4165, 2.0245, 0.1233)');
    L.push('结束后 第三格盒子 visible=' + (v.scene.getObjectByName('补_盒台盒子_third_盒体') || {}).visible + ' / 第一格盒子 visible=' + (v.scene.getObjectByName('补_盒台盒子_first_盒体') || {}).visible);
    return L.join('\n');
  });
  console.log('--- 结束 ---\n' + endState);
  await pg.screenshot({ path: path.join(ROOT, '_checks/flow63_end.png') });
  await b.close(); server.close();
})();
