const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9752;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 600000 });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));
  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    a.trigger(); for (let i = 0; i < 2022; i++) a.update(1/60);
    v.scene.updateMatrixWorld(true);
    document.querySelectorAll('.topbar,.panel,.footer,.stage > *,.action-toast,#overlay').forEach(e => { if (e.tagName!=='CANVAS' && !e.querySelector('canvas')) e.style.display='none'; });
    v.scene.traverse(o => { if (o.isMesh) o.visible = false; });
    const w = v.scene.getObjectByName('IRB_J4_WRIST');
    w.visible = true;
    w.material = new T.MeshStandardMaterial({ color: 0x2f4358, side: T.DoubleSide, roughness: 0.5 });
    v.scene.background = new T.Color(0xf2f5f8);
    /* 相机按腕罩包围盒自动取 */
    const bb = new T.Box3().setFromObject(w), c = bb.getCenter(new T.Vector3()), s = bb.getSize(new T.Vector3());
    const R = Math.max(s.x,s.y,s.z)/2, d = R*3.2;
    v.controls.enabled = false;
    v.camera.position.set(c.x + d*0.55, c.y + d*0.45, c.z + d*0.75);
    v.camera.lookAt(c); v.camera.fov = 32; v.camera.updateProjectionMatrix();
    v.controls.target.copy(c); v.camera.updateMatrixWorld(true);
    v.renderer.setSize(window.innerWidth, window.innerHeight, false);
    return { name: w.name, vis: w.visible, culled: w.frustumCulled, mat: w.material.type,
      bb: [bb.min.toArray().map(n=>+n.toFixed(2)), bb.max.toArray().map(n=>+n.toFixed(2))],
      parentChain: (()=>{let p=w, out=[]; while(p){out.push(p.type+':'+(p.name||'-')+':vis='+p.visible); p=p.parent;} return out;})() };
  });
  console.log(JSON.stringify(info, null, 1));
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(ROOT, 'tools/qa/_scratch/round142/_wristonly.png') });
  console.log('shot ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
