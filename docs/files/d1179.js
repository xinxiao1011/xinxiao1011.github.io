/* probe_parts.js —— 末端放置台一带到底有哪些件（端点/圆盘/安装盘）
 * 目的：确认「夹爪 / 吸盘 / 喷胶阀」三件各自法兰盘的世界坐标、顶面高度、圆心与外径。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9581;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_p_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin;
      v.scene.updateMatrixWorld(true);
      const box = new T.Box3(new T.Vector3(-0.75, 1.60, 0.45), new T.Vector3(0.05, 2.75, 1.35));
      const list = [];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
        const bb = new T.Box3().setFromObject(o);
        if (!bb.intersectsBox(box)) return;
        const sz = bb.getSize(new T.Vector3());
        if (sz.length() < 0.004) return;
        const g = o.geometry, ix = g.index, pa = g.attributes.position;
        const tris = ix ? ix.count / 3 : pa.count / 3;
        // 父链
        let chain = [], p = o.parent, n = 0;
        while (p && n++ < 4) { chain.push(p.name || '(无名)'); p = p.parent; }
        list.push({
          name: o.name || '(无名)', vis: o.visible, tris: Math.round(tris),
          bb: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(x => +x.toFixed(4)),
          chain: chain.join(' < '),
        });
      });
      list.sort((a, b) => a.name.localeCompare(b.name));
      return { n: list.length, list };
    });
    console.log('共 ' + out.n + ' 件');
    for (const it of out.list) {
      console.log(`${it.vis ? ' ' : '·'} ${it.name.padEnd(28)} tris=${String(it.tris).padStart(6)}  bb=[${it.bb.join(', ')}]  ${it.chain}`);
    }
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
