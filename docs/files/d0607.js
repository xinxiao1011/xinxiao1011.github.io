// 导出某个节点的世界坐标点云（下采样），用于 Python 画三视图定位子结构。
// node dump_points.js 工作台_工装01 out.json [step]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/Desktop/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const NODE = process.argv[2] || '工作台_工装01';
const OUT = process.argv[3] || '_checks/points.json';
const STEP = parseInt(process.argv[4] || '4');
(async () => {
  await new Promise(r => server.listen(9141, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9141/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async (NODE, STEP) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    const o = v.scene.getObjectByName(NODE);
    if (!o) return { err: 'no ' + NODE };
    o.updateMatrixWorld(true);
    const pos = o.geometry.attributes.position, M = o.matrixWorld, p = new THREE.Vector3();
    const arr = [];
    for (let i = 0; i < pos.count; i += STEP) {
      p.fromBufferAttribute(pos, i).applyMatrix4(M);
      arr.push(+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4));
    }
    return { n: pos.count, arr };
  }, NODE, STEP);
  if (out.err) console.log(out.err);
  else { fs.writeFileSync(OUT, JSON.stringify(out.arr)); console.log(NODE, 'verts', out.n, '->', out.arr.length / 3, 'pts', OUT); }
  await b.close(); server.close();
})();
