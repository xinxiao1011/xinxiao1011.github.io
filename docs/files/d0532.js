// 吸盘近距离多视角出图：node tools/qa/_cup_shot.js '[{"name":"cup_a","dir":[0,0.25,1],"dist":0.9}]'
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
  await new Promise(r => server.listen(9299, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 950 });
  const errs = [];
  pg.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' || /\[Twin\]/.test(m.text())) errs.push('[' + m.type() + '] ' + m.text()); });
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9299/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const info = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const v = tw.scene.getObjectByName('FLOW_VAC');
    const o = {};
    if (v) {
      const bb = new THREE.Box3().setFromObject(v);
      o.vac = { pos: v.position.toArray().map(n => +n.toFixed(4)), min: bb.min.toArray().map(n => +n.toFixed(4)), max: bb.max.toArray().map(n => +n.toFixed(4)), kids: v.children.length };
      o.parts = [];
      v.traverse(m => { if (m.isMesh) o.parts.push({ n: m.name, cn: m.userData.cn, mat: m.material.name, tris: m.geometry.index ? m.geometry.index.count / 3 : 0 }); });
    }
    o.meshes = tw.meshes.length;
    o.hasCupScene = !!tw.cupScene;
    return o;
  });
  console.log(JSON.stringify(info, null, 1));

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
      if (v.only) {
        tw.scene.traverse(o => { if (o.isMesh) o.visible = (o.name === v.only); });
      }
      if (v.solo) {
        tw.scene.traverse(o => {
          if (!o.isMesh) return;
          if (o.name.startsWith('VAC_')) return;
          o.visible = false;
        });
      }
      if (v.hidePlate) {
        tw.scene.traverse(o => { if (o.isMesh && /^BATCH_/.test(o.name)) o.visible = false; });
      }
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      document.querySelectorAll('.label3d').forEach(e => { e.style.display = 'none'; });
      const target = new THREE.Vector3(...(v.at ? v.at : [-0.443, 1.95, 0.871]));
      const dir = new THREE.Vector3(...v.dir).normalize();
      const d = v.dist || 0.8;
      tw.camera.position.copy(target).addScaledVector(dir, d);
      tw.camera.lookAt(target);
      tw.camera.near = 0.02;
      tw.camera.updateProjectionMatrix();
      tw.controls.target.copy(target);
      tw.controls.update();
      tw.renderer.render(tw.scene, tw.camera);
    }, v);
    await pg.screenshot({ path: path.join(ROOT, '_checks', v.name + '.png') });
    console.log('shot', v.name);
  }
  if (errs.length) console.log(errs.slice(0, 12).join('\n'));
  await b.close(); server.close();
})();
