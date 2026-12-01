// 用 fa.heat（流程六实际载体）验证爪指夹持
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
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
  await new Promise(r => server.listen(9277, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9277/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const mm = n => +(n * 1000).toFixed(2);
    const f = (n, d = 4) => +n.toFixed(d);
    const bb = o => new T.Box3().setFromObject(o);
    const gj = v.gripJaw;

    // 逐帧跑到 i=6 后，打印 fa.heat 与爪指
    fa.reset(); fa.trigger();
    let g = 0, snap = null;
    while (fa.active && g++ < 20000) {
      const s = fa.state();
      if (s.stage === 5 && s.seg === 6 && s.local > 0.2) { snap = fa.state(); break; }
      fa.update(0.02);
    }
    const H = fa.heat;
    const hb = bb(H);
    const nb = bb(gj.n), pb = bb(gj.p);
    out.push(`[i=6] seg=${snap.seg} gapNow=${gj.gapNow} held6=${fa.held6}`);
    out.push(`FLOW_HEAT bbox: x ${f(hb.min.x)}~${f(hb.max.x)}  y ${f(hb.min.y)}~${f(hb.max.y)}  z ${f(hb.min.z)}~${f(hb.max.z)}`);
    out.push(`  件宽(x)=${mm(hb.max.x-hb.min.x)} 件高(y)=${mm(hb.max.y-hb.min.y)} 件深(z)=${mm(hb.max.z-hb.min.z)}`);
    out.push(`N爪 z ${f(nb.min.z)}~${f(nb.max.z)}  x ${f(nb.min.x)}~${f(nb.max.x)}`);
    out.push(`P爪 z ${f(pb.min.z)}~${f(pb.max.z)}  x ${f(pb.min.x)}~${f(pb.max.x)}`);

    const nc = nb.getCenter(new T.Vector3()), pc = pb.getCenter(new T.Vector3());
    const dx = Math.abs(nc.x-pc.x), dy = Math.abs(nc.y-pc.y), dz = Math.abs(nc.z-pc.z);
    const axis = dx>dy&&dx>dz?'x':dy>dz?'y':'z';
    out.push(`开合轴=${axis}  N-P中心差 dx=${mm(dx)} dy=${mm(dy)} dz=${mm(dz)}`);

    const nC = nc[axis], pC = pc[axis];
    let inner = nC > pC ? nb.min[axis] - pb.max[axis] : pb.min[axis] - nb.max[axis];
    const w = hb.max[axis] - hb.min[axis];
    out.push(`爪指内距(沿${axis})=${mm(inner)}mm  件宽(沿${axis})=${mm(w)}mm  咬入=${mm(w-inner)}mm 单边=${mm((w-inner)/2)}mm`);

    // 爪指是否在件两侧（开合轴），且在件高度范围内
    const jawLo = Math.min(nb.min[axis], pb.min[axis]), jawHi = Math.max(nb.max[axis], pb.max[axis]);
    out.push(`爪指覆盖 ${f(jawLo)}~${f(jawHi)}  vs 件 ${f(hb.min[axis])}~${f(hb.max[axis])} → 件在爪指间=${jawLo<=hb.min[axis]&&jawHi>=hb.max[axis]}`);
    // y 重叠
    const yOverlap = Math.min(nb.max.y, pb.max.y, hb.max.y) - Math.max(nb.min.y, pb.min.y, hb.min.y);
    out.push(`爪指与件 y 重叠 ${mm(yOverlap)}mm`);
    return out;
  });
  console.log(L.join('\n'));
  await b.close(); server.close();
})();
