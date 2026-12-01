/* 夹持/放置干涉测量：跑到指定段，量盒子和夹爪、工具、支撑面之间的重叠 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9244, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9244/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => { const v = window.__twin; v.setAnimationPlaying(false); if (v.mixer) v.mixer.setTime(0); });
  await pg.evaluate(() => window.__twin.flowAction.trigger());
  for (const [seg, loc, tag] of [[5, 0.05, 'HOLD_SRC'], [8, 0.05, 'ON_BELT'], [14, 0.05, 'IN_FIX']]) {
    await pg.waitForFunction((s, l) => { const st = window.__twin.flowAction.state(); return st.seg > s || (st.seg === s && st.local >= l); }, { timeout: 90000, polling: 25 }, seg, loc);
    console.log(await pg.evaluate((tag) => {
      const THREE = window.__THREE, v = window.__twin, f = n => (+n).toFixed(4), L = [];
      const A = o => new THREE.Box3().setFromObject(o);
      const box = v.flowAction.box;
      const bb = A(box);
      L.push('===== ' + tag + ' =====');
      L.push('box  y[' + f(bb.min.y) + ',' + f(bb.max.y) + '] x[' + f(bb.min.x) + ',' + f(bb.max.x) + '] z[' + f(bb.min.z) + ',' + f(bb.max.z) + ']');
      const ov = (a, b) => { if (!a.intersectsBox(b)) return 0; const o = a.clone().intersect(b); const s = o.getSize(new THREE.Vector3()); return s.x * s.y * s.z * 1e9; };
      for (const n of ['补_夹爪_蓝色本体', '补_夹爪_指-1', '补_夹爪_指1', '补_夹爪_导向块', 'FLOW_TOOL', 'FLOW_TOOL_JAWN', 'FLOW_TOOL_JAWP']) {
        const o = v.scene.getObjectByName(n) || v.root.getObjectByName(n);
        if (!o) { L.push(n + ' (缺)'); continue; }
        const ob = A(o);
        L.push(n.padEnd(16) + ' vis=' + o.visible + ' y[' + f(ob.min.y) + ',' + f(ob.max.y) + '] x[' + f(ob.min.x) + ',' + f(ob.max.x) + '] z[' + f(ob.min.z) + ',' + f(ob.max.z) + ']' + (o.visible ? '  与盒子重叠=' + ov(bb, ob).toFixed(1) + ' mm³' : ''));
      }
      // 支撑面：足迹内最高命中面（排除盒子自身 / 盒台静止盒）
      const inBox = o => { let p = o; while (p) { if (p === box || p.name === 'FLOW_BOX') return true; p = p.parent; } return false; };
      const targets = []; v.scene.traverse(o => { if (o.isMesh && !inBox(o) && !/^补_盒台盒子/.test(o.name)) targets.push(o); });
      const rc = new THREE.Raycaster();
      let top = -9;
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
        const x = bb.min.x + 0.002 + (bb.max.x - bb.min.x - 0.004) * i / 4;
        const z = bb.min.z + 0.002 + (bb.max.z - bb.min.z - 0.004) * j / 4;
        rc.set(new THREE.Vector3(x, 3.6, z), new THREE.Vector3(0, -1, 0));
        const h = rc.intersectObjects(targets, false)[0];
        if (h && h.point.y <= bb.max.y + 1e-6) top = Math.max(top, h.point.y);
      }
      L.push('足迹内最高支撑面 y=' + f(top) + '  盒底=' + f(bb.min.y) + '  → 差 ' + f((top - bb.min.y) * 1000) + ' mm');
      return L.join('\n');
    }, tag));
  }
  await b.close(); server.close();
})();
