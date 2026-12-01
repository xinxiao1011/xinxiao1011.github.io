/* 量「放置点」处盒子底面与支撑面的干涉量（穿模深度）
 * 对 SRC / BELT / FIX 三个放置点，在盒子足迹上打 7x7 竖直射线（盒子自身隐藏），
 * 取每个采样点的最高命中面 y，与盒子底面比较：
 *   命中面 y > 盒底  → 穿模（盒子被埋进支撑面）
 *   命中面 y < 盒底  → 悬空
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9241, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9241/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 500));
  console.log(await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, f = n => (+n).toFixed(4), L = [];
    const box = v.flowAction.box;
    const bb0 = new THREE.Box3().setFromObject(box);
    L.push('FLOW_BOX 局部盒体: body 0.11x0.117x0.11, lid@y+0.0685 0.11x0.02x0.11');
    L.push('FLOW_BOX 尺寸 ' + f((bb0.max.x - bb0.min.x) * 1000) + ' x ' + f((bb0.max.y - bb0.min.y) * 1000) + ' x ' + f((bb0.max.z - bb0.min.z) * 1000) + ' mm');
    L.push('group 原点相对盒底 = +' + f((box.position.y - bb0.min.y) * 1000) + ' mm');
    box.visible = false;

    const P = v.flowAction.positions;
    const pts = {
      SRC:  { x: P.src.x,  z: P.src.z,  y: P.src.y  },
      BELT: { x: P.belt.x, z: P.belt.z, y: P.belt.y },
      FIX:  { x: P.fix.x,  z: P.fix.z,  y: P.fix.y  },
    };
    L.push('SEAT=' + JSON.stringify(P.seat) + '  BOX_BOTTOM=' + P.boxBottom.toFixed(4) + '  GRIP_DROP=' + P.gripDrop);
    const rc = new THREE.Raycaster();
    // Raycaster 不理会 visible，必须按父子关系排除 FLOW_BOX 自身的网格
    const inBox = o => { let p = o; while (p) { if (p === box || p.name === 'FLOW_BOX') return true; p = p.parent; } return false; };
    const targets = []; v.scene.traverse(o => { if (o.isMesh && !inBox(o) && !/^补_盒台盒子/.test(o.name)) targets.push(o); });
    // 足迹 0.11x0.11，内缩 2mm
    const half = 0.055 - 0.002;
    for (const name of ['SRC', 'BELT', 'FIX']) {
      const { x: cx, z: cz, y: cy } = pts[name];
      box.position.set(cx, cy, cz);
      box.updateMatrixWorld(true);
      L.push('');
      L.push('=== ' + name + '  (' + f(cx) + ', ' + f(cz) + ') 足迹 7x7 ===');
      let top = -1e9, bot = 1e9, hitNames = {};
      const rows = [];
      for (let i = 0; i < 7; i++) {
        const row = [];
        for (let j = 0; j < 7; j++) {
          const x = cx - half + (2 * half) * i / 6;
          const z = cz - half + (2 * half) * j / 6;
          rc.set(new THREE.Vector3(x, 3.6, z), new THREE.Vector3(0, -1, 0));
          // 只认「不高于盒顶」的面：传送带上方有摄像头龙门（2.6~2.77），会挡住带面
          const h = rc.intersectObjects(targets, false).find(k => k.point.y <= cy + 0.0785 + 1e-6);
          if (!h) { row.push('  ----  '); continue; }
          const y = h.point.y;
          top = Math.max(top, y); bot = Math.min(bot, y);
          hitNames[h.object.name || '?'] = (hitNames[h.object.name || '?'] || 0) + 1;
          row.push(f(y) + ' ');
        }
        rows.push('  ' + row.join(' '));
      }
      rows.forEach(r => L.push(r));
      L.push('  支撑面最高 y=' + f(top) + '  最低 y=' + f(bot));
      L.push('  命中件: ' + Object.keys(hitNames).map(k => k + '×' + hitNames[k]).join(', '));
      const bb = new THREE.Box3().setFromObject(box);
      L.push('  盒子当前 y[' + f(bb.min.y) + ', ' + f(bb.max.y) + ']  底面 y=' + f(bb.min.y));
      const pen = top - bb.min.y;
      L.push('  >>> 与最高支撑面差 = ' + f(pen * 1000) + ' mm  ' + (pen > 0.0009 ? '【穿模/被埋】' : (pen < -0.0009 ? '【悬空】' : '【贴面】')));
      // 把 three 坐标写回 group 位置，便于比较目标点
      L.push('  group.position = (' + f(box.position.x) + ', ' + f(box.position.y) + ', ' + f(box.position.z) + ')');
    }
    box.visible = true;
    return L.join('\n');
  }));
  await b.close(); server.close();
})();
