// 皮带落点精查：立柱身份/bbox + 10mm 净空图 + 出图
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const OUT = ROOT + '/_checks';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9297, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9297/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const f = (n, d = 4) => +(+n).toFixed(d);
    const chain = o => { const a = []; let p = o; while (p && a.length < 4) { a.push(p.name || '(无)'); p = p.parent; } return a.join('<'); };
    fa.reset(); fa.trigger();
    let g = 0; while (fa.active && g++ < 90000) fa.update(0.02);
    v.scene.updateMatrixWorld(true);

    const rc = new T.Raycaster();
    const tg = []; v.scene.traverse(o => { if (o.isMesh && o.visible !== false && !/^FLOW_/.test(o.name || '')) tg.push(o); });
    // 排除 FLOW_ 组（扫描面等），但保留 flow 造的盒/盖用于识别
    const down = new T.Vector3(0, -1, 0);
    const hitAt = (x, z, y0 = 3.40, far = 1.6) => {
      rc.set(new T.Vector3(x, y0, z), down); rc.far = far;
      return rc.intersectObjects(tg, false).filter(q => q.distance > 0.0008)[0] || null;
    };

    out.push('=== 皮带区「高于带面 2.009 的实体」精查（10mm 格，只列 >2.05 的）===');
    const tall = new Map();
    for (let x = 0.80; x <= 1.14; x += 0.01) {
      for (let z = 0.60; z <= 0.92; z += 0.01) {
        const h = hitAt(+x.toFixed(3), +z.toFixed(3));
        if (!h) continue;
        const y = 3.40 - h.distance;
        if (y > 2.05) {
          const k = chain(h.object);
          if (!tall.has(k)) tall.set(k, { n: 0, minx: 9, maxx: -9, minz: 9, maxz: -9, maxy: -9, miny: 9 });
          const t = tall.get(k);
          t.n++; t.minx = Math.min(t.minx, x); t.maxx = Math.max(t.maxx, x);
          t.minz = Math.min(t.minz, z); t.maxz = Math.max(t.maxz, z);
          t.maxy = Math.max(t.maxy, y); t.miny = Math.min(t.miny, y);
        }
      }
    }
    if (!tall.size) out.push('  （无）');
    for (const [k, t] of tall) {
      out.push(`  ${k}`);
      out.push(`     采样 x[${f(t.minx, 2)},${f(t.maxx, 2)}] z[${f(t.minz, 2)},${f(t.maxz, 2)}]  顶 ${f(t.maxy)} 底 ${f(t.miny)}  格数 ${t.n}`);
    }

    out.push('');
    out.push('=== 净空图：盒足迹 110×110 内「带面以上最高的实体」（10mm 格）===');
    out.push('      ' + [0.88, 0.90, 0.92, 0.94, 0.96, 0.98, 1.00, 1.02, 1.04].map(v => v.toFixed(2).padStart(6)).join(''));
    [0.68, 0.70, 0.72, 0.74, 0.76, 0.78, 0.80, 0.82].forEach(z => {
      const row = [0.88, 0.90, 0.92, 0.94, 0.96, 0.98, 1.00, 1.02, 1.04].map(x => {
        const h = hitAt(x, z);
        const y = h ? 3.40 - h.distance : 2.0;
        return (y > 2.05 ? '*' : '.').padStart(6);   // * = 有凸起，. = 带面平整
      });
      out.push(`z=${z.toFixed(2)} ` + row.join(''));
    });

    out.push('');
    out.push('=== 带面真实 x 范围（z=0.68 / 0.86 两列下打，看 2.0088 的边界）===');
    [0.68, 0.86].forEach(z => {
      let a = null, c = null;
      for (let x = 0.60; x <= 1.30; x += 0.005) {
        const h = hitAt(+x.toFixed(3), z);
        const y = h ? 3.40 - h.distance : NaN;
        const onBelt = Math.abs(y - 2.0088) < 0.004;
        if (onBelt && a === null) a = +x.toFixed(3);
        if (onBelt) c = +x.toFixed(3);
      }
      out.push(`  z=${z}: 带面 x ${a} ~ ${c}  （宽 ${a !== null ? ((c - a) * 1000).toFixed(0) : '-'} mm）`);
    });
    return out.join('\n');
  });
  console.log(L);

  // 出图
  await pg.evaluate(() => { try { document.querySelectorAll('#hud,#hmi,#panel,.panel,#labels,#labelRoot').forEach(e => e.style.display = 'none'); } catch (e) { } });
  const shot = async (name, camPos, target, fov) => {
    await pg.evaluate(([cp, tg, fv]) => {
      const v = window.__twin, T = window.__THREE;
      v.camera.position.set(cp[0], cp[1], cp[2]);
      v.camera.fov = fv; v.camera.updateProjectionMatrix();
      v.controls.target.set(tg[0], tg[1], tg[2]);
      v.camera.lookAt(new T.Vector3(tg[0], tg[1], tg[2])); v.controls.update();
    }, [camPos, target, fov]);
    await wait(500);
    await pg.screenshot({ path: path.join(OUT, name) });
    console.log('  -> ' + name);
  };
  await shot('_f8_belt_persp.png', [1.62, 2.72, 1.42], [0.96, 2.06, 0.76], 30);
  await shot('_f8_belt_front.png', [0.96, 2.42, 1.42], [0.96, 2.06, 0.76], 30);
  await shot('_f8_belt_top.png', [0.961, 3.10, 0.762], [0.961, 2.06, 0.760], 26);
  await b.close(); server.close();
})();
