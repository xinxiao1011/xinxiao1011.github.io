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
  await new Promise(r => server.listen(9281, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9281/index.html?v=1', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    const scene = v.scene;
    scene.updateMatrixWorld(true);

    const info = (name) => {
      const o = v.root.getObjectByName(name) || scene.getObjectByName(name);
      if (!o) return name + ' : 缺失';
      const bb = new THREE.Box3().setFromObject(o);
      const vis = (() => { let q = o; while (q) { if (!q.visible) return false; q = q.parent; } return true; })();
      return name + ' vis=' + vis + ' mesh=' + o.isMesh +
        ' w=[' + bb.min.toArray().map(n => n.toFixed(4)) + ']~[' + bb.max.toArray().map(n => n.toFixed(4)) + ']' +
        ' c=' + bb.getCenter(new THREE.Vector3()).toArray().map(n => n.toFixed(4));
    };
    L.push('=== 关键件 ===');
    for (const n of ['工作台_工装45', '工作台_工装02', '工作台_工装75', '工作台_工装76', '工作台_工装77',
      '工作台_工装03', '工作台_台面04', '工作台_工装01', '工作台_工装67']) L.push(info(n));

    // 工装45 板面高度图（15×15 竖射线，只打这件）
    const m45 = v.root.getObjectByName('工作台_工装45');
    const bb45 = new THREE.Box3().setFromObject(m45);
    const rc = new THREE.Raycaster();
    const ray = (x, z, y0 = 2.6) => {
      rc.set(new THREE.Vector3(x, y0, z), new THREE.Vector3(0, -1, 0));
      const hs = rc.intersectObject(m45, true).filter(o => o.object.isMesh);
      return hs.length ? hs[0].point.y : null;
    };
    L.push('\n=== 工装45（固定台/盖子台）板面高度图 15x15 ===');
    L.push('x范围 ' + bb45.min.x.toFixed(4) + '~' + bb45.max.x.toFixed(4) + '  z范围 ' + bb45.min.z.toFixed(4) + '~' + bb45.max.z.toFixed(4));
    const N = 15;
    for (let j = 0; j < N; j++) {
      const z = bb45.min.z + (bb45.max.z - bb45.min.z) * (j + 0.5) / N;
      const row = [];
      for (let i = 0; i < N; i++) {
        const x = bb45.min.x + (bb45.max.x - bb45.min.x) * (i + 0.5) / N;
        const y = ray(x, z);
        row.push(y == null ? ' -- ' : (y * 1000).toFixed(0).padStart(4));
      }
      L.push('z=' + z.toFixed(3) + ' | ' + row.join(' '));
    }

    // 工装75 芯片：顶面高度图 + 精确包围盒
    const m75 = v.root.getObjectByName('工作台_工装75');
    if (m75) {
      const bb = new THREE.Box3().setFromObject(m75);
      L.push('\n=== 工装75 芯片 ===');
      L.push('bbox ' + bb.min.toArray().map(n => n.toFixed(4)) + ' ~ ' + bb.max.toArray().map(n => n.toFixed(4)));
      // 该件是否被合批（visible=false 一般是合批后原件）
      let q = m75, visChain = [];
      while (q) { visChain.push((q.name || q.type) + ':' + q.visible); q = q.parent; }
      L.push('可见链 ' + visChain.join(' -> '));
      // 芯片台顶板与坑：沿 x 扫 9 个点，只打芯片台
      const st = v.root.getObjectByName('工作台_工装02');
      const bs = new THREE.Box3().setFromObject(st);
      L.push('\n=== 芯片台 工装02 bbox ' + bs.min.toArray().map(n => n.toFixed(3)) + ' ~ ' + bs.max.toArray().map(n => n.toFixed(3)));
      const rc2 = new THREE.Raycaster();
      for (let j = 0; j < 7; j++) {
        const z = bs.min.z + (bs.max.z - bs.min.z) * (j + 0.5) / 7;
        const row = [];
        for (let i = 0; i < 9; i++) {
          const x = bs.min.x + (bs.max.x - bs.min.x) * (i + 0.5) / 9;
          rc2.set(new THREE.Vector3(x, 3.0, z), new THREE.Vector3(0, -1, 0));
          const h = rc2.intersectObject(scene, true).filter(o => o.object.isMesh &&
            !/^BATCH_/.test(o.object.name) && !/^补_/.test(o.object.name))[0];
          row.push(h ? (h.point.y * 1000).toFixed(0).padStart(4) : ' -- ');
        }
        L.push('z=' + z.toFixed(3) + ' | ' + row.join(' '));
      }
    }

    // FLOW_BOX 与盒盖
    const fb = scene.getObjectByName('FLOW_BOX');
    if (fb) {
      L.push('\n=== FLOW_BOX === pos=' + fb.position.toArray().map(n => n.toFixed(4)));
      fb.children.forEach(c => {
        const bb = new THREE.Box3().setFromObject(c);
        L.push(' child ' + c.type + ' bb ' + bb.min.toArray().map(n => n.toFixed(4)) + ' ~ ' + bb.max.toArray().map(n => n.toFixed(4)));
      });
      const bb = new THREE.Box3().setFromObject(fb);
      L.push(' whole ' + bb.min.toArray().map(n => n.toFixed(4)) + ' ~ ' + bb.max.toArray().map(n => n.toFixed(4)));
    }

    // 末端放置台吸盘（工装01 腹下）
    L.push('\n=== 末端放置台吸嘴附近 ===');
    const p01 = v.root.getObjectByName('工作台_工装01');
    const bb01 = new THREE.Box3().setFromObject(p01);
    L.push('工装01 bbox ' + bb01.min.toArray().map(n => n.toFixed(3)) + ' ~ ' + bb01.max.toArray().map(n => n.toFixed(3)));
    const pts = [[-0.443, 0.871], [-0.45, 0.87], [-0.193, 0.959], [-0.2, 0.96]];
    for (const [x, z] of pts) {
      let y = 2.0, hits = [];
      rc.set(new THREE.Vector3(x, 2.05, z), new THREE.Vector3(0, -1, 0));
      for (const h of rc.intersectObject(p01, true).filter(o => o.object.isMesh).slice(0, 6)) hits.push(h.point.y.toFixed(4));
      L.push('(' + x + ',' + z + ') 自上而下命中: ' + hits.join(' | '));
    }

    // 盒子台 / 传送带几何确认
    L.push('\n=== 传送带台面04 bbox / 摄像头 ===');
    const b4 = new THREE.Box3().setFromObject(v.root.getObjectByName('工作台_台面04'));
    L.push('台面04 bbox ' + b4.min.toArray().map(n => n.toFixed(3)) + ' ~ ' + b4.max.toArray().map(n => n.toFixed(3)));

    L.push('\n=== 已合批件名（含 75/45/02 的） ===');
    scene.traverse(o => { if (o.isMesh && /^BATCH_/.test(o.name)) { /* noop */ } });

    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
