const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9288, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9288/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(800);
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const f = n => +n.toFixed(4);
    const bbOf = o => { o.updateWorldMatrix(true, true); const b = new T.Box3().setFromObject(o); return { min: [f(b.min.x), f(b.min.y), f(b.min.z)], max: [f(b.max.x), f(b.max.y), f(b.max.z)] }; };
    fa.trigger(); let g = 0; while (fa.active && g < 40000) { fa.update(0.02); g++; }
    fa.active = false;
    const res = { steps: g, state: fa.state() };
    const valve = v.dispenseValve;
    res.valvePos = valve.group.position.toArray().map(f);
    res.valveScale = f(valve.group.scale.x);
    res.valveRotY = f(valve.group.rotation.y);
    res.valveBB = bbOf(valve.group);
    res.valveKids = valve.group.children.map(m => ({ name: m.name, bb: bbOf(m) }));
    res.chip = fa.chip ? bbOf(fa.chip) : null;
    res.lid = fa.lid ? bbOf(fa.lid) : null;
    res.vac = bbOf(fa.vac);
    res.tool = bbOf(fa.tool);
    const J6 = fa.rigs.J6;
    res.J6 = J6.getWorldPosition(new T.Vector3()).toArray().map(f);
    // 法兰面：J6 局部 z=0.1063 处
    const fp = new T.Vector3(0, 0, 0.1063).applyMatrix4(J6.matrixWorld);
    res.flangePt = fp.toArray().map(f);
    // 竖直射线：阀顶正中上方往下看是否有遮挡
    const rc = new T.Raycaster();
    const probe = (x, z) => {
      rc.set(new T.Vector3(x, 3.4, z), new T.Vector3(0, -1, 0));
      const hits = rc.intersectObjects(v.scene.children, true).filter(h => {
        let o = h.object; while (o) { if (!o.visible) return false; o = o.parent; }
        return h.object.isMesh;
      });
      return hits.slice(0, 4).map(h => ({ n: h.object.name || '(anon)', y: f(h.point.y) }));
    };
    const vb = res.valveBB;
    const cx = (vb.min[0] + vb.max[0]) / 2, cz = (vb.min[2] + vb.max[2]) / 2;
    res.rayTopCenter = probe(cx, cz);
    res.rayValvePos = probe(-0.684, 0.867);
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
