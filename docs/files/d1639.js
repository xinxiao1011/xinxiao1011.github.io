/* 第 116 轮 · 拾取自检（点横梁 / 点伸缩杆所在区域） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9518;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
(async () => {
  let b = null;
  try {
    await new Promise(r => server.listen(PORT, r));
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_pk_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 760 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await new Promise(r => setTimeout(r, 900));
    console.log(await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, out = [];
      v.scene.updateMatrixWorld(true);
      const pick = (obj, tag) => {
        const bb = new T.Box3().setFromObject(obj), p = bb.getCenter(new T.Vector3());
        v.camera.position.set(p.x + 0.25, p.y + 0.18, p.z + 0.40);
        v.camera.lookAt(p); v.camera.updateMatrixWorld();
        v.renderer.render(v.scene, v.camera);
        const rc = new T.Raycaster(); rc.setFromCamera(new T.Vector2(0, 0), v.camera);
        const hit = rc.intersectObjects(v.meshes.filter(m => m.visible), false)[0];
        out.push(tag + ' → ' + (hit ? hit.object.name : 'MISS'));
      };
      const beam = v.unloadArm.group.children.filter(c => /悬臂横梁/.test(c.name))[0];
      const slide = v.unloadArm.group.children.filter(c => /立式滑台/.test(c.name))[0];
      pick(beam, '横梁');
      pick(slide, '立式滑台');
      return out.join('\n');
    }));
  } catch (e) { console.error('FAIL:', e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
