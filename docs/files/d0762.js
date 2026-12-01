/**
 * 第 139 轮验收：HMI 屏幕上的「订单一」任务指令
 * ---------------------------------------------------------------------------
 * 验三件事：
 *   ① 屏幕画布里确实有订单卡（hotspots 与 screenState）；
 *   ② 卡片上的点在三维里能被射线命中，uv → hitTest 返回 order-1；
 *   ③ 真实鼠标点击（DOM 事件 → 拾取）能启动十段流程；点卡片以外不该启动。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9641;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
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
    headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1400, height: 900, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3600));

  const probe = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const built = v._hmiBuilt;
    const scr = built.screen;
    scr.updateMatrixWorld(true);
    const P = scr.geometry.parameters;
    const toPx = (u, vv) => {
      const local = new T.Vector3((u - 0.5) * P.width, (vv - 0.5) * P.height, 0);
      const world = local.applyMatrix4(scr.matrixWorld);
      const ndc = world.clone().project(v.camera);
      const r = v.renderer.domElement.getBoundingClientRect();
      return { x: r.left + (ndc.x + 1) / 2 * r.width, y: r.top + (1 - ndc.y) / 2 * r.height, ndc: [ndc.x, ndc.y] };
    };
    // 卡片中心（画布 y=218）与卡片外一点（画布 y=340 大字区）
    const inCard = toPx(0.5, 1 - 218 / 600);
    const outCard = toPx(0.5, 1 - 340 / 600);
    // 从相机穿过卡片中心打射线，看第一个命中的是不是屏幕、uv 判定是否 order-1
    const rc = new T.Raycaster();
    rc.setFromCamera(new T.Vector2(inCard.ndc[0], inCard.ndc[1]), v.camera);
    const hits = rc.intersectObjects(v.meshes, false);
    const h0 = hits[0];
    return {
      orders: built.orders,
      state0: built.screenState,
      hotspots: built.hotspots,
      inCard, outCard,
      firstHit: h0 ? { name: h0.object.name || h0.object.userData.cn, isScreen: !!h0.object.userData.hmiScreen, uv: h0.uv ? [h0.uv.x, h0.uv.y] : null, hitTest: h0.uv ? built.hitTest(h0.uv.x, h0.uv.y) : null } : null,
      canvasRect: (() => { const r = v.renderer.domElement.getBoundingClientRect(); return { left: r.left, top: r.top, w: r.width, h: r.height }; })(),
      active: v.flowAction.active,
    };
  });
  console.log('== 屏幕内容 ==');
  console.log(JSON.stringify(probe, null, 1));

  // ① 先点卡片以外（应不启动）
  await pg.mouse.click(probe.outCard.x, probe.outCard.y);
  await new Promise(r => setTimeout(r, 400));
  const afterOut = await pg.evaluate(() => ({
    active: window.__twin.flowAction.active,
    toast: (document.querySelector('.action-toast') || {}).textContent || '',
    st: window.__twin._hmiBuilt.screenState,
  }));
  console.log('\n== 点卡片以外 ==');
  console.log(JSON.stringify(afterOut, null, 1));

  // ② 再点卡片（应启动）
  await pg.mouse.click(probe.inCard.x, probe.inCard.y);
  await new Promise(r => setTimeout(r, 600));
  const afterIn = await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    return { active: fa.active, stage: fa.stage, seg: fa.seg, elapsed: +fa.elapsed.toFixed(2), st: window.__twin._hmiBuilt.screenState };
  });
  console.log('\n== 点「订单一」卡片 ==');
  console.log(JSON.stringify(afterIn, null, 1));

  // ③ 推进 3 秒，看屏幕进度/阶段是否跟着走
  await pg.evaluate(() => { const fa = window.__twin.flowAction; for (let i = 0; i < 180; i++) fa.update(1 / 60); });
  await new Promise(r => setTimeout(r, 300));
  const afterRun = await pg.evaluate(() => {
    const fa = window.__twin.flowAction, st = fa.state();
    return { stageName: st.stageName, seg: st.seg + 1 + '/' + st.total, segLabel: st.segLabel, elapsed: +fa.elapsed.toFixed(2), st: window.__twin._hmiBuilt.screenState };
  });
  console.log('\n== 推进 3 s ==');
  console.log(JSON.stringify(afterRun, null, 1));

  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
