/**
 * 第 130 轮取证：把场景里所有 `工作台_*` 件按「件名分组」列出来（包围盒 / 尺寸 / 中心 / 网格数），
 * 用来对照用户截图认出那套「四排气缸工装」到底由哪几个件组成。
 * 同时输出一张带编号的总览图：每件在屏幕上的中心处打一个序号。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round130');
const PORT = 9541;
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream',
};
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

const LIST = () => {
  const T = window.__THREE, v = window.__twin;
  const groups = new Map();
  v.root.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const nm = o.name || '(no name)';
    if (!groups.has(nm)) groups.set(nm, []);
    groups.get(nm).push(o);
  });
  const rows = [];
  for (const [nm, meshes] of groups) {
    const box = new T.Box3();
    let verts = 0;
    for (const m of meshes) {
      box.union(new T.Box3().setFromObject(m));
      const g = m.geometry;
      verts += (g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0)) / 3;
    }
    const s = box.getSize(new T.Vector3()), c = box.getCenter(new T.Vector3());
    rows.push({
      name: nm,
      meshes: meshes.length,
      tris: Math.round(verts),
      size: [+(s.x * 419.1).toFixed(0), +(s.y * 419.1).toFixed(0), +(s.z * 419.1).toFixed(0)], // mm
      center: [+c.x.toFixed(3), +c.y.toFixed(3), +c.z.toFixed(3)],
      visible: meshes.some(m => m.visible),
    });
  }
  rows.sort((a, b) => a.name.localeCompare(b.name, 'zh'));
  return { count: rows.length, rows };
};

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1500, height: 900 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));
  const data = await pg.evaluate(LIST);
  fs.writeFileSync(path.join(OUT, 'parts.json'), JSON.stringify(data, null, 1));
  console.log('objects:', data.count);

  // 按「体积从小」找相似件：打印尺寸接近的成组候选
  const tiny = data.rows.filter(r => r.size[0] * r.size[1] * r.size[2] < 400 * 400 * 400);
  console.log('--- 小件 (<400mm 立方) ---');
  for (const r of tiny) console.log(r.name.padEnd(18), String(r.meshes).padStart(3), r.size.join('×').padEnd(14), r.center.join(','));
  await b.close();
  srv.close();
})();
