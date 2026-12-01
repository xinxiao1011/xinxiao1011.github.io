/* 第 116 轮 · 下料机械手 15 件本地 mm 包围盒（判断横梁端面 / 滑台 / 气爪各在哪） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9510;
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
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_p116_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    const out = await pg.evaluate(() => {
      const v = window.__twin, arm = v.unloadArm, K = 0.00238555;
      const f = n => Math.round(n * 10) / 10;
      const rows = [];
      arm.group.children.forEach(c => {
        if (!c.geometry || !c.geometry.boundingBox) { rows.push({ name: c.name, kind: 'group', kids: c.children.length }); return; }
        const bb = c.geometry.boundingBox;
        rows.push({
          name: c.name.replace('下料机械手 · ', ''), faces: c.geometry.index ? c.geometry.index.count / 3 : 0,
          x: [f(bb.min.x), f(bb.max.x)], y: [f(bb.min.y), f(bb.max.y)], z: [f(bb.min.z), f(bb.max.z)],
          pos: [f(c.position.x), f(c.position.y), f(c.position.z)], vis: c.visible,
        });
      });
      return {
        rows, endC: arm.endParts.map(m => m.name.replace('下料机械手 · ', '')),
        lowC: arm.lowerParts.map(m => m.name.replace('下料机械手 · ', '')),
        jawC: arm.jawParts.length, BEAM_EXT: arm.BEAM_EXT_MM, CYL: arm.CYL_REF_MM,
        restYaw: arm.group.userData.restYawDeg,
      };
    });
    console.log('endParts:', out.endC.join(' | '));
    console.log('lowerParts:', out.lowC.join(' | '), 'jawParts', out.jawC, 'BEAM_EXT', out.BEAM_EXT, 'CYL', out.CYL, 'yaw', out.restYaw);
    console.log('name'.padEnd(22), 'faces'.padStart(6), '  x[mm]'.padEnd(18), 'y[mm]'.padEnd(18), 'z[mm]'.padEnd(18), 'pos');
    for (const r of out.rows) {
      if (r.kind === 'group') { console.log(r.name.padEnd(22), '  [Group x' + r.kids + ']'); continue; }
      console.log(String(r.name).padEnd(22), String(r.faces).padStart(6), ('  ' + r.x[0] + '~' + r.x[1]).padEnd(18), ('  ' + r.y[0] + '~' + r.y[1]).padEnd(18), ('  ' + r.z[0] + '~' + r.z[1]).padEnd(18), JSON.stringify(r.pos), r.vis ? '' : 'HIDDEN');
    }
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
