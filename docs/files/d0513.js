// 精确检测"凹字形立板"：对每个 mesh，沿两个水平轴分别扫顶部高度轮廓，
// 找"两端高、中间明显低"的凹槽。跳过空 bin。输出候选件。
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9170, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 700, height: 500 });
  await pg.goto('http://127.0.0.1:9170/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const rows = await pg.evaluate(() => {
    const v = window.__twin, k = 1 / (v.normalizeScale || 1);
    const out = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (o.name.startsWith('BATCH')) return;
      const pos = o.geometry.attributes.position;
      if (!pos) return;
      const n = pos.count;
      if (n < 100) return;
      const e = o.matrixWorld.elements;
      const xf = (i) => {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        return [(e[0]*x+e[4]*y+e[8]*z+e[12])*k, (e[1]*x+e[5]*y+e[9]*z+e[13])*k, (e[2]*x+e[6]*y+e[10]*z+e[14])*k];
      };
      let mnx=1e9,mxx=-1e9,mny=1e9,mxy=-1e9,mnz=1e9,mxz=-1e9;
      for (let i=0;i<n;i++){ const p=xf(i); if(p[0]<mnx)mnx=p[0]; if(p[0]>mxx)mxx=p[0]; if(p[1]<mny)mny=p[1]; if(p[1]>mxy)mxy=p[1]; if(p[2]<mnz)mnz=p[2]; if(p[2]>mxz)mxz=p[2]; }
      const sx=mxx-mnx, sy=mxy-mny, sz=mxz-mnz;
      if (sy < 0.05) return;         // 竖直高度范围
      const thick = Math.min(sx, sz);
      const wide = Math.max(sx, sz);
      if (wide < 0.08) return;
      if (thick > 0.30) return;                    // 立板（薄）
      // 沿长边扫 16 段，找凹槽（跳过空 bin）
      const alongX = sx >= sz;
      const bins = 16;
      const segLen = (alongX ? sx : sz) / bins;
      const tops = new Array(bins).fill(null);
      for (let i=0;i<n;i++){
        const p=xf(i);
        const t = alongX ? (p[0]-mnx) : (p[2]-mnz);
        const bi = Math.min(bins-1, Math.max(0, Math.floor(t/segLen)));
        if (tops[bi]===null || p[1] > tops[bi]) tops[bi] = p[1];
      }
      // 找连续的"低洼"段：中间若干 bin 明显低于两端
      const valid = tops.map((t,i)=>t===null?-1:i).filter(i=>i>=0);
      if (valid.length < bins*0.6) return;
      const leftMax = Math.max(tops[0]||0, tops[1]||0);
      const rightMax = Math.max(tops[bins-1]||0, tops[bins-2]||0);
      const midBins = tops.slice(Math.floor(bins*0.3), Math.floor(bins*0.7)).filter(t=>t!==null);
      if (!midBins.length) return;
      const midMax = Math.max(...midBins);
      const midMin = Math.min(...midBins);
      const drop = Math.min(leftMax, rightMax) - midMin;
      if (drop > 0.04) {
        out.push({ n: o.name, mat: o.material&&o.material.name, size:[sx,sy,sz].map(x=>x.toFixed(3)), drop: drop.toFixed(3), tops: tops.map(t=>t===null?-1:Math.round(t*1000)) });
      }
    });
    return out.sort((a,b)=>parseFloat(b.drop)-parseFloat(a.drop));
  });
  console.log(JSON.stringify(rows, null, 1));
  await b.close(); server.close();
})();
