// 检测"凹字形立板"：沿水平方向扫描每个 mesh 的顶部高度轮廓，找"高-低-高"起伏
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9174, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 700, height: 500 });
  await pg.goto('http://127.0.0.1:9174/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const rows = await pg.evaluate(() => {
    const v = window.__twin, k = 1 / (v.normalizeScale || 1);
    const out = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (o.name.startsWith('BATCH')) return;
      const g = o.geometry;
      const pos = g.attributes.position;
      if (!pos) return;
      const n = pos.count;
      if (n < 50) return;
      // 世界坐标顶点范围
      const e = o.matrixWorld.elements;
      const xf = (i) => {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        return [(e[0]*x+e[4]*y+e[8]*z+e[12])*k, (e[1]*x+e[5]*y+e[9]*z+e[13])*k, (e[2]*x+e[6]*y+e[10]*z+e[14])*k];
      };
      let mnx=1e9,mxx=-1e9,mny=1e9,mxy=-1e9,mnz=1e9,mxz=-1e9;
      for (let i=0;i<n;i++){ const p=xf(i); if(p[0]<mnx)mnx=p[0]; if(p[0]>mxx)mxx=p[0]; if(p[1]<mny)mny=p[1]; if(p[1]>mxy)mxy=p[1]; if(p[2]<mnz)mnz=p[2]; if(p[2]>mxz)mxz=p[2]; }
      const sx=mxx-mnx, sy=mxy-mny, sz=mxz-mnz;
      // 只关注"立板"：一个水平维度 > 0.12，竖直维度 > 0.12，厚度 < 0.12
      if (sy < 0.12) return;
      if (Math.max(sx, sz) < 0.12) return;
      const thick = Math.min(sx, sz);
      if (thick > 0.12) return;
      // 沿长边方向（sx 和 sz 中大的那个）扫 20 段，记录每段最高点
      const alongX = sx >= sz;
      const bins = 20;
      const segLen = (alongX ? sx : sz) / bins;
      const tops = new Array(bins).fill(-1e9);
      for (let i=0;i<n;i++){
        const p=xf(i);
        const t = alongX ? (p[0]-mnx) : (p[2]-mnz);
        const bi = Math.min(bins-1, Math.max(0, Math.floor(t/segLen)));
        if (p[1] > tops[bi]) tops[bi] = p[1];
      }
      // 归一化 tops，判断是否"中间明显低于两端"（凹字形）
      const tmin = Math.min(...tops), tmax = Math.max(...tops);
      const range = tmax - tmin;
      if (range < 0.04) return;   // 高度起伏不够
      // 左端、右端、中间
      const left = (tops[0]+tops[1])/2;
      const right = (tops[bins-1]+tops[bins-2])/2;
      const mid = tops[Math.floor(bins/2)];
      const midIdx = Math.floor(bins/2);
      const midVal = Math.min(tops[midIdx-1], tops[midIdx], tops[midIdx+1]);
      // 凹字形：中间最低点明显低于两端
      if ((left - midVal) > 0.05 && (right - midVal) > 0.05) {
        out.push({ n: o.name, mat: o.material && o.material.name, size: [sx,sy,sz].map(x=>x.toFixed(3)), tops: tops.map(x=>Math.round(x*1000)) });
      }
    });
    return out;
  });
  console.log(JSON.stringify(rows, null, 1));
  await b.close(); server.close();
})();
