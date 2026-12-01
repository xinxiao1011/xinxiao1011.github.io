// 出图：原始 GLB（含被删掉的旧立柱）—— 判断原始下料机械手的完整装配
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const OUT = path.join(ROOT, '_checks');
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
  await new Promise(r => server.listen(9331, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));

  // 原始 GLB 坐标：工装11 x1169~1192 y953~1074 z2062~2116；工装16 x1190~1265 y865~912 z2032~2128
  const shots = [
    ['o1_wide',   'cx=1.62&cy=1.52&cz=1.50&tx=1.12&ty=0.90&tz=2.085&fov=36'],
    ['o2_arm',    'cx=1.45&cy=1.25&cz=1.66&tx=1.15&ty=0.95&tz=2.085&fov=34'],
    ['o3_head',   'cx=1.35&cy=1.02&cz=1.86&tx=1.227&ty=0.888&tz=2.080&fov=30'],
    ['o4_front',  'cx=1.227&cy=0.888&cz=1.84&tx=1.227&ty=0.888&tz=2.080&fov=30'],
    ['o5_side',   'cx=1.46&cy=0.888&cz=2.080&tx=1.227&ty=0.888&tz=2.080&fov=30'],
    ['o6_top',    'cx=1.227&cy=1.13&cz=2.080&tx=1.227&ty=0.888&tz=2.080&fov=30'],
    ['o7_cut',    'cx=1.36&cy=1.02&cz=1.88&tx=1.225&ty=0.92&tz=2.080&fov=30&clip=1.180,1.280,0.850,1.000,2.025,2.140'],
  ];
  for (const [nm, qs] of shots) {
    await pg.goto('http://127.0.0.1:9331/tools/qa/orig.html?' + qs, { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__done === true || window.__err, { timeout: 180000 });
    const err = await pg.evaluate(() => window.__err || null);
    if (err) { console.log(nm + ' LOAD ERROR ' + err); continue; }
    await wait(700);
    await pg.screenshot({ path: path.join(OUT, nm + '.png') });
    console.log('  ' + nm);
  }
  // 打印 工装1x 的原始包围盒
  await pg.goto('http://127.0.0.1:9331/tools/qa/orig.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__done === true, { timeout: 180000 });
  const parts = await pg.evaluate(() => window.__parts);
  const want = parts.filter(p => /工作台_工装1[0-9]$/.test(p.n) || /工作台_工装2[0-9]$/.test(p.n));
  console.log('\n=== 原始 GLB 中 工装10~29 的包围盒（mm）===');
  want.forEach(p => console.log(`${p.n.padEnd(14)} x ${p.x[0]}~${p.x[1]}  y ${p.y[0]}~${p.y[1]}  z ${p.z[0]}~${p.z[1]}`));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
