/* 十段流程逐帧扫掠碰撞检查（第 123 轮）
 *   跑完十条流程，每 SAMPLE 帧做一次「机械臂 83 件 × 静态件」包围盒检测，
 *   统计有干涉的帧数与干涉对。改前 / 改后各跑一次比对，新增即为问题。
 * 用法：node tools/qa/sweep_collide.js [tag]
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const PORT = 9429;
const TAG = process.argv[2] || 'new';
const SAMPLE = 5;          // 每 5 帧检一次（1/60 步长 → 12 Hz 采样）
const PEN_MM = 5;          // 判定为干涉的最小穿透（mm）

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
  await pg.setViewport({ width: 900, height: 700 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 400));

  const res = await pg.evaluate((SAMPLE, PEN_MM) => {
    const THREE = window.__THREE, v = window.__twin, a = v.flowAction, root = v.root;
    const isArm = o => { for (let p = o; p; p = p.parent) if (/^RIG_J/.test(p.name || '')) return true; return false; };
    const PROPS = /补_夹爪|补_吸盘|^盒|盒盖|芯片|散热器|胶线|气浪|扫描|识别框|工件|气缸推杆/;
    const arm = [], stat = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      if (isArm(o)) arm.push(o); else if (!PROPS.test(o.name || '')) stat.push(o);
    });

    const bA = arm.map(() => new THREE.Box3()), bS = stat.map(() => new THREE.Box3());
    let frames = 0, hitFrames = 0;
    const pairs = new Map();

    a.trigger();
    let guard = 0;
    while (a.active && guard < 60000) {
      a.update(1 / 60);
      guard++; frames++;
      if (frames % SAMPLE) continue;

      for (let i = 0; i < arm.length; i++) bA[i].setFromObject(arm[i]);
      for (let j = 0; j < stat.length; j++) bS[j].setFromObject(stat[j]);

      let hit = false;
      for (let i = 0; i < arm.length; i++) {
        for (let j = 0; j < stat.length; j++) {
          const A = bA[i], S = bS[j];
          if (!A.intersectsBox(S)) continue;
          const ix = Math.min(A.max.x, S.max.x) - Math.max(A.min.x, S.min.x);
          const iy = Math.min(A.max.y, S.max.y) - Math.max(A.min.y, S.min.y);
          const iz = Math.min(A.max.z, S.max.z) - Math.max(A.min.z, S.min.z);
          const pen = Math.min(ix, iy, iz) * 419.1;
          if (pen <= PEN_MM) continue;
          hit = true;
          const key = arm[i].name + ' × ' + stat[j].name;
          const rec = pairs.get(key) || { n: 0, max: 0, stage: a.stage + 1 };
          rec.n++; rec.max = Math.max(rec.max, pen);
          pairs.set(key, rec);
        }
      }
      if (hit) hitFrames++;
    }

    return {
      frames, sampled: Math.floor(frames / SAMPLE), hitFrames,
      pairs: [...pairs.entries()].map(([k, v]) => ({ k, ...v })).sort((x, y) => y.max - x.max),
    };
  }, SAMPLE, PEN_MM);

  console.log(`[${TAG}] 总帧 ${res.frames}，采样 ${res.sampled} 帧，有干涉 ${res.hitFrames} 帧`);
  console.log(`[${TAG}] 干涉对 ${res.pairs.length} 组：`);
  for (const p of res.pairs.slice(0, 25)) {
    console.log(`   ${p.k.padEnd(46, ' ')} 出现 ${String(p.n).padStart(4)} 帧  最深 ${p.max.toFixed(0)} mm  流程${p.stage}`);
  }
  console.log('页面错误：' + (errs.length ? errs.join(' | ') : '无'));
  fs.writeFileSync(path.join(__dirname, `_sweep_${TAG}.json`), JSON.stringify(res, null, 1), 'utf8');

  await browser.close();
  server.close();
})().catch(e => { console.error('失败：' + e.message); process.exit(1); });
