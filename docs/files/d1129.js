// 量清楚「夹爪」在夹住散热器时的真实几何：
//   ① 各开合量下 指内距 / 外廓宽
//   ② 爪头/夹指 相对爪口(gripPoint) 的竖直范围（决定能不能伸进盒口）
//   ③ 件体与爪头在 0.172 开合量下是否干涉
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
  await new Promise(r => server.listen(9263, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9263/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const f = (n, d = 4) => (n == null ? 'null' : +n.toFixed(d));
    const mm = n => +(n * 1000).toFixed(2);

    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 8000) {
      const s = fa.state();
      if (s.stage === 3 && s.seg === 13 && s.local > 0.3) break;
      fa.update(0.02);
    }
    out.push(`到位 stage=${fa.state().stage} seg=${fa.state().seg}`);

    const bbOf = (nm) => {
      const o = v.root.getObjectByName(nm);
      if (!o) return null;
      return new T.Box3().setFromObject(o);
    };
    const NAMES = ['补_夹爪_爪头-1', '补_夹爪_爪头1', '补_夹爪_指-1', '补_夹爪_指1'];

    // 件体（FLOW_HEAT 组原点 = 件底中心，件 88.3×57.3×88.3）
    const partBB = () => {
      const c = fa.heat.position;
      return new T.Box3(
        new T.Vector3(c.x - 0.04414, c.y, c.z - 0.04414),
        new T.Vector3(c.x + 0.04414, c.y + 0.0573, c.z + 0.04414));
    };

    for (const gv of [0, 0.172, 0.18, 0.30, 0.60, 1.0]) {
      fa.setGrip(gv);
      fa.update(0);
      v.scene.updateMatrixWorld(true);
      const gp = fa.gripPoint();
      const bbM = bbOf(NAMES[0]), bbP = bbOf(NAMES[1]);
      // 指内距 = 两爪头相对内表面的距离
      const gap = mm(bbP.min.x - bbM.max.x);
      const outer = mm(bbP.max.x - bbM.min.x);
      // 竖直：爪头底面相对爪口
      const tipBot = mm(Math.min(bbM.min.y, bbP.min.y) - gp.y);
      const tipTop = mm(Math.max(bbM.max.y, bbP.max.y) - gp.y);
      // 夹指（更长的那一段）
      const fM = bbOf(NAMES[2]), fP = bbOf(NAMES[3]);
      const fg = (fM && fP) ? mm(fP.min.x - fM.max.x) : 'na';
      const fBot = (fM && fP) ? mm(Math.min(fM.min.y, fP.min.y) - gp.y) : 'na';
      // 干涉：爪头 bbox 与件体 bbox 的 x 重叠量
      const P = partBB();
      const ox = Math.min(bbP.max.x, P.max.x) - Math.max(bbP.min.x, P.min.x);
      const oxM = Math.min(bbM.max.x, P.max.x) - Math.max(bbM.min.x, P.min.x);
      const oy = Math.min(bbP.max.y, P.max.y) - Math.max(bbP.min.y, P.min.y);
      out.push(`grip=${gv.toFixed(3)} 指内距=${gap}mm 外廓=${outer}mm  爪头 y ${tipBot}~${tipTop}mm  夹指内距=${fg} 夹指底=${fBot}mm  ` +
        `爪头×件 x重叠 ${mm(ox)}/${mm(oxM)}mm  y重叠 ${mm(oy)}mm`);
    }
    return out;
  });

  console.log(L.join('\n'));
  if (errs.length) console.log('ERR: ' + errs.join(' | '));
  await b.close(); server.close();
})();
