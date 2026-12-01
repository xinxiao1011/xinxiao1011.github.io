/* probe_valve_jump.js —— 点胶阀「挂上」那一刻到底跳不跳：
 *   A 停放在台上（原样）
 *   B 旧口径 vlvGrip + setValveMounted(true)
 *   C 贴盘 dock + 保持世界位姿
 * 同时把「针尖」定义成：整个阀组里、距阀轴 12 mm 以内、y 最小的顶点
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9594;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_vj_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const out = await pg.evaluate(() => {
      const THREE = window.__THREE, v = window.__twin, fa = v.flowAction, MM = 1 / 0.00238555;
      const YAX = new THREE.Vector3(0, 1, 0), XAX = new THREE.Vector3(1, 0, 0), ZAX = new THREE.Vector3(0, 0, 1);
      const setP = p => {
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, p[0]);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, p[1]);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, p[2]);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - p[1] - p[2]);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, p[0]);
        v.root.updateMatrixWorld(true);
      };
      let vg = null;
      v.scene.traverse(o => { if (o.isMesh && /安装盘/.test(o.name || '')) { let q = o; while (q.parent && q.parent !== v.scene) q = q.parent; vg = q; } });
      const bbox = () => { const bb = new THREE.Box3().setFromObject(vg); return [bb.min.y, bb.max.y].map(n => +n.toFixed(5)); };
      const needle = () => {
        let bestY = Infinity, bp = null, nm = '';
        vg.traverse(o => {
          if (!o.isMesh || !o.geometry || !o.geometry.attributes) return;
          const pa = o.geometry.attributes.position, m = o.matrixWorld, p = new THREE.Vector3();
          for (let i = 0; i < pa.count; i++) {
            p.fromBufferAttribute(pa, i).applyMatrix4(m);
            if (Math.hypot(p.x + 0.684, p.z - 0.867) > 0.012) continue;
            if (p.y < bestY) { bestY = p.y; bp = p.clone(); nm = o.name; }
          }
        });
        return bp ? { y: +bp.y.toFixed(5), p: bp.toArray().map(n => +n.toFixed(5)), nm } : null;
      };
      const R = {};
      R.parked = { bbox: bbox(), needle: needle(), origin: vg.getWorldPosition(new THREE.Vector3()).toArray().map(n => +n.toFixed(5)) };

      // B 旧口径挂载
      setP([-0.2097, 0.5715, 0.4246]);
      fa.rigs.J6.attach(vg);
      vg.position.set(0, 0, 0.14065);
      vg.rotation.set(-Math.PI / 2, 0, 0);
      v.root.updateMatrixWorld(true);
      R.oldMount = { bbox: bbox(), needle: needle(), j6: fa.rigs.J6.getWorldPosition(new THREE.Vector3()).toArray().map(n => +n.toFixed(5)), origin: vg.getWorldPosition(new THREE.Vector3()).toArray().map(n => +n.toFixed(5)) };

      // 复原
      v.scene.attach(vg);
      vg.position.copy(fa.valveHome ? fa.valveHome.pos : vg.position);
      v.root.updateMatrixWorld(true);
      // 兜底：用记录的位置
      return R;
    });
    console.log(JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
