const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1080, height: 600 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 2600));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    v._autoFrame = false; v.controls.enabled = false;
    v.camera.up.set(0, 1, 0);
    v.camera.position.set(5.6, 1.2, -5.6);
    v.camera.fov = 36; v.camera.near = 0.03; v.camera.far = 3000;
    v.camera.updateProjectionMatrix();
    v.controls.target.set(0, 1.0, -0.6);
    v.camera.lookAt(new T.Vector3(0, 1.0, -0.6));
    v.camera.updateMatrixWorld(true);
    const rc = new T.Raycaster();
    const res = [];
    for (const [px, py] of [[0.78, 0.52], [0.86, 0.60], [0.70, 0.55], [0.42, 0.60], [0.30, 0.62]]) {
      const ndc = new T.Vector2(px * 2 - 1, -(py * 2 - 1));
      rc.setFromCamera(ndc, v.camera);
      const hits = rc.intersectObjects(v.scene.children, true).filter(h => h.distance < 40);
      const hit = hits[0];
      if (hit) {
        const m = hit.object.material;
        res.push({ px, py, n: hit.object.name, mat: m.name, col: m.color ? '#' + m.color.getHexString() : '', em: m.emissive ? '#' + m.emissive.getHexString() : '', d: +hit.distance.toFixed(2), p: hit.point.toArray().map(x => +x.toFixed(2)) });
      } else res.push({ px, py, none: true });
    }
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
