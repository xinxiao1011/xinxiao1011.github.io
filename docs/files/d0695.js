// 夹爪区域出图：node tools/qa/_grip_shot.js '[{"name":"g1","dir":[0.5,0.1,0.85],"dist":0.5,"at":[-0.19,1.9,0.96],"hide":["FLOW_TOOL","FLOW_VAC"]}]'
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
  await new Promise(r => server.listen(9312, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 950 });
  const errs = [];
  pg.on('console', m => { if (m.type() === 'error' || /\[Twin\]/.test(m.text())) errs.push('[' + m.type() + '] ' + m.text()); });
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9312/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const info = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const o = { meshes: tw.meshes.length, hasGripScene: !!tw.gripScene, hasCupScene: !!tw.cupScene };
    const t = tw.scene.getObjectByName('FLOW_TOOL');
    if (t) { const bb = new THREE.Box3().setFromObject(t); o.tool = { pos: t.position.toArray().map(v => +v.toFixed(4)), min: bb.min.toArray().map(v => +v.toFixed(3)), max: bb.max.toArray().map(v => +v.toFixed(3)) }; }
    return o;
  });
  console.log(JSON.stringify(info));

  const views = JSON.parse(process.argv[2] || '[]');
  for (const v of views) {
    await pg.evaluate((v) => {
      const THREE = window.__THREE, tw = window.__twin;
      if (!window.__hudHidden) {
        const st = document.createElement('style');
        st.textContent = '#app > *:not(#stage), #stage > *:not(canvas) { display:none !important; }';
        document.head.appendChild(st);
        const stage = document.getElementById('stage');
        if (stage) { stage.style.position = 'fixed'; stage.style.left = '0'; stage.style.top = '0'; stage.style.width = '1200px'; stage.style.height = '950px'; stage.style.zIndex = '1'; }
        window.__hudHidden = true;
      }
      tw.setAnimationPlaying(false); tw.setAutoRotate(false);
      // 复位可见性
      tw.scene.traverse(o => { if (o.isMesh) o.visible = true; });
      for (const nm of (v.hide || [])) { const o = tw.scene.getObjectByName(nm); if (o) o.visible = false; }
      if (v.hideBatches) tw.scene.traverse(o => { if (/^BATCH_/.test(o.name)) o.visible = false; });
      if (v.hideTable) { const o = tw.scene.getObjectByName('工作台_工装01'); if (o) o.visible = false; }
      if (v.onlyNames) {
        const keep = new Set(v.onlyNames);
        tw.scene.traverse(o => { if (o.isMesh) o.visible = keep.has(o.name); });
      }
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      document.querySelectorAll('.label3d').forEach(e => { e.style.display = 'none'; });
      const target = new THREE.Vector3(...(v.at || [-0.19, 1.9, 0.96]));
      const dir = new THREE.Vector3(...(v.dir || [0.5, 0.1, 0.85])).normalize();
      tw.camera.position.copy(target).addScaledVector(dir, v.dist || 0.5);
      tw.camera.lookAt(target);
      tw.camera.near = 0.01;
      tw.camera.updateProjectionMatrix();
      tw.controls.target.copy(target);
      tw.controls.update();
      tw.renderer.render(tw.scene, tw.camera);
    }, v);
    await pg.screenshot({ path: path.join(ROOT, '_checks', v.name + '.png') });
    console.log('shot', v.name);
  }
  if (errs.length) console.log(errs.slice(0, 10).join('\n'));
  await b.close(); server.close();
})();
