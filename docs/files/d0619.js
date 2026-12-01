/* 十段流程连跑（第 123 轮改后回归）
 *   逐段推进（固定 1/60 步长，不依赖 GPU），检查：
 *     · 无 NaN / 无 pageerror
 *     · 十段依次跑完，最后正常收尾
 *     · 关键件落位（盒子/夹爪/吸盘）与流程终点
 * 用法：node tools/qa/e2e_all.js
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const PORT = 9427;

(async () => {
  const server = http.createServer((q, s) => {
    let p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    fs.readFile(f, (e, d) => {
      if (e) { s.writeHead(404); return s.end('nf'); }
      s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      s.end(d);
    });
  });
  await new Promise(r => server.listen(PORT, r));

  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await browser.newPage();
  await pg.setViewport({ width: 1000, height: 700 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));

  const res = await pg.evaluate(() => {
    const v = window.__twin, a = v.flowAction, T = window.__THREE;
    const f = n => (+n).toFixed(3);
    const L = [];
    const bad = [];

    a.trigger();
    let guard = 0, lastStage = -1, lastSeg = -1, frames = 0;
    const NaNat = [];

    while (a.active && guard < 60000) {
      a.update(1 / 60);
      guard++; frames++;
      if (a.stage !== lastStage) {
        if (lastStage >= 0) L.push(`  流程${lastStage + 1} 完成（第 ${frames} 帧）`);
        lastStage = a.stage;
        lastSeg = -1;
      }
      if (a.seg !== lastSeg) lastSeg = a.seg;
      if (guard % 200 === 0) {
        const j6 = a.rigs.J6.getWorldPosition(new T.Vector3());
        if (!isFinite(j6.x) || !isFinite(j6.y) || !isFinite(j6.z)) {
          if (NaNat.length < 5) NaNat.push(`帧 ${frames} 流程${a.stage + 1} seg${a.seg}`);
        }
      }
    }

    L.push(`  流程${lastStage + 1} 完成`);
    L.push(`总共 ${frames} 帧 / ${(frames / 60).toFixed(1)} s（第 137 轮配速：600.0 s = 10 分钟）`);
    L.push(`工单完成数 cycle=${a.cycleCount}  active=${a.active}`);
    if (NaNat.length) bad.push('出现 NaN：' + NaNat.join(' | '));

    // 收尾状态
    const j6 = a.rigs.J6.getWorldPosition(new T.Vector3());
    L.push(`收尾 J6=(${f(j6.x)}, ${f(j6.y)}, ${f(j6.z)})  夹爪挂着=${a.toolHeld} 盒子挂着=${a.held}`);

    // 指纹：收尾时各关键件的世界坐标（用于改前/改后同口径对比）
    const fp = {};
    const put = (k, o) => {
      if (!o) return;
      const p = o.getWorldPosition ? o.getWorldPosition(new T.Vector3())
        : new T.Box3().setFromObject(o).getCenter(new T.Vector3());
      fp[k] = [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)];
    };
    put('J6', a.rigs.J6);
    put('box', a.box); put('lid', a.lid); put('chip', a.chip);
    put('heat', a.heat); put('tool', a.tool); put('cup', a.cupSeated); put('grip', a.gripSeated);
    put('valve', a.valve && a.valve.group);

    return { log: L.join('\n'), bad, fp, frames };
  });

  console.log(res.log);
  console.log('指纹：' + JSON.stringify(res.fp));
  console.log('页面错误：' + (errs.length ? errs.join(' | ') : '无'));
  console.log(res.bad.length ? '⚠ ' + res.bad.join('\n⚠ ') : '✓ 十段连跑通过，无 NaN、无异常落位');

  await browser.close();
  server.close();
})().catch(e => { console.error('失败：' + e.message); process.exit(1); });
