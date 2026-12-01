// 吸盘流程验证：挂上法兰后的定位（J6 局部系）、与法兰/台板的间隙、途中截图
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
  await new Promise(r => server.listen(9302, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  pg.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });
  await pg.goto('http://127.0.0.1:9302/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const info = () => pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin, fa = tw.flowAction;
    const v = tw.scene.getObjectByName('FLOW_VAC');
    const j6 = tw.root.getObjectByName('RIG_J6');
    j6.updateWorldMatrix(true, false);
    const bb = new THREE.Box3().setFromObject(v);
    const inv = new THREE.Matrix4().copy(j6.matrixWorld).invert();
    const bl = bb.clone().applyMatrix4(inv);
    // 法兰件（机械臂_法兰01/02）世界包围盒，用来判断吸盘顶面有没有戳进法兰
    const fl = [];
    tw.scene.traverse(o => { if (o.isMesh && /^机械臂_法兰/.test(o.name)) fl.push(new THREE.Box3().setFromObject(o)); });
    const fbb = fl.length ? fl.reduce((a, c) => a.union(c), new THREE.Box3()) : null;
    return {
      held: fa.vacHeld, stage: fa.stage, seg: fa.seg, t: +fa.elapsed.toFixed(2),
      vacWorld: [bb.min.toArray().map(n => +n.toFixed(4)), bb.max.toArray().map(n => +n.toFixed(4))],
      vacInJ6: [bl.min.toArray().map(n => +n.toFixed(4)), bl.max.toArray().map(n => +n.toFixed(4))],
      flangeWorld: fbb ? [fbb.min.toArray().map(n => +n.toFixed(4)), fbb.max.toArray().map(n => +n.toFixed(4))] : null,
      parent: v.parent && v.parent.name,
    };
  });

  console.log('idle', JSON.stringify(await info()));

  await pg.evaluate(() => {
    const tw = window.__twin;
    if (!window.__hudHidden) {
      const st = document.createElement('style');
      st.textContent = '#app > *:not(#stage), #stage > *:not(canvas) { display:none !important; }';
      document.head.appendChild(st);
      const stage = document.getElementById('stage');
      if (stage) { stage.style.position = 'fixed'; stage.style.left = '0'; stage.style.top = '0'; stage.style.width = '1200px'; stage.style.height = '900px'; stage.style.zIndex = '1'; }
      window.__hudHidden = true;
    }
    tw.setAutoRotate(false);
  });

  const aim = (tag, dist, dir) => pg.evaluate(({ dist, dir }) => {
    const THREE = window.__THREE, tw = window.__twin;
    const v = tw.scene.getObjectByName('FLOW_VAC');
    const bb = new THREE.Box3().setFromObject(v);
    const c = bb.getCenter(new THREE.Vector3());
    const d = new THREE.Vector3(...dir).normalize().multiplyScalar(dist);
    tw.camera.position.copy(c).add(d);
    tw.camera.lookAt(c);
    tw.camera.near = 0.02; tw.camera.updateProjectionMatrix();
    tw.controls.target.copy(c); tw.controls.update();
    tw.renderer.render(tw.scene, tw.camera);
  }, { dist, dir });

  await pg.evaluate(() => window.__twin.flowAction.trigger());

  let heldOn = null, shotMounted = false, shotPick = false;
  const log = [];
  for (let i = 0; i < 700; i++) {
    await new Promise(r => setTimeout(r, 150));
    const s = await info();
    log.push(s);
    if (s.held && !heldOn) {
      heldOn = s;
      await aim('mounted', 0.95, [0.55, 0.18, 0.82]);
      await pg.screenshot({ path: path.join(ROOT, '_checks/cup_flow_mounted.png') });
      shotMounted = true;
    }
    if (s.held && !shotPick && s.t > (heldOn ? heldOn.t : 0) + 3.0) {
      await aim('lid', 0.95, [0.6, 0.25, 0.76]);
      await pg.screenshot({ path: path.join(ROOT, '_checks/cup_flow_lid.png') });
      shotPick = true;
    }
    if (i === 40) { await aim('mid', 1.0, [0.6, 0.2, 0.78]); await pg.screenshot({ path: path.join(ROOT, '_checks/cup_flow_mid.png') }); }
    if (s.stage >= 3) break;
  }
  const last = log[log.length - 1];
  console.log('mounted sample', JSON.stringify(heldOn));
  console.log('last', JSON.stringify(last));
  await pg.evaluate(() => window.__twin.flowAction.reset());
  await new Promise(r => setTimeout(r, 500));
  const after = await info();
  console.log('after reset', JSON.stringify(after));
  console.log('errors', errs.length ? errs.slice(0, 5) : 'none');
  fs.writeFileSync(path.join(ROOT, '_checks/cup_flow_log.json'), JSON.stringify(log.map(s => ({ t: s.t, held: s.held, stage: s.stage, seg: s.seg })), null, 0));
  await b.close(); server.close();
})();
