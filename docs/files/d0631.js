/* 第 112 轮最终核对：吸盘装配位置、标签、台上三件、场景统计 */
const puppeteer = require('puppeteer-core');
const path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9412, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--window-size=1600,1000']
  });
  const pg = await b.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:9412/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(2000);
  const r = await pg.evaluate(() => {
    const v = window.__twin, TH = window.__THREE, S = v.normalizeScale || 1;
    const pick = cn => {
      const out = [];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry) return;
        if ((o.userData && o.userData.cn) !== cn) return;
        const bb = new TH.Box3().setFromObject(o);
        out.push({
          name: o.name,
          tris: o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3,
          min: bb.min.toArray().map(n => +n.toFixed(4)),
          max: bb.max.toArray().map(n => +n.toFixed(4)),
          topMM: +((bb.max.y - 2.1202) / S).toFixed(2)
        });
      });
      return out;
    };
    const labels = (v.labels || []).map(L => (L.spec && L.spec.text) || '?');
    let meshes = 0, tris = 0;
    v.scene.traverse(o => { if (o.isMesh && o.geometry) { meshes++; tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; } });
    return {
      meshes, tris, cup: pick('吸盘'), grip: pick('夹爪'),
      table: pick('末端放置台').length,
      labels: labels, nLabels: labels.length,
      hasCupLabel: labels.some(t => String(t).indexOf('吸盘') === 0),
      hasGripLabel: labels.some(t => String(t).indexOf('夹爪') === 0),
      fps: (document.getElementById('hud-fps') || {}).textContent
    };
  });
  console.log('=== 场景 ===');
  console.log('meshes', r.meshes, ' tris', Math.round(r.tris), ' fps', r.fps);
  console.log('=== 台上三件 ===');
  console.log('末端放置台 件数', r.table);
  console.log('吸盘 :', JSON.stringify(r.cup, null, 1));
  console.log('夹爪 :', JSON.stringify(r.grip, null, 1));
  console.log('=== 标签 ===');
  console.log('共', r.nLabels, '条；含吸盘', r.hasCupLabel, '；含夹爪', r.hasGripLabel);
  console.log(r.labels.filter(t => /吸盘|夹爪|末端放置台/.test(String(t))).join(' | '));
  console.log('=== 报错 ===');
  console.log(errs.length ? errs.join('\n') : 'none');
  await b.close(); server.close();
})();
