/* 抬升姿态验证（第 123 轮）
 *   ① 逐个抬升姿态做「机械臂 × 静态件」包围盒碰撞，并与改动前（.bak123）逐对比对，
 *      只报**新增**的干涉对 —— 抬高按理不该蹭到东西，新增即为问题。
 *   ② 给三个代表姿态出图（默认机位），供人眼比对实拍。
 * 用法：node tools/qa/verify_lift.js
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const PORT = 9417;
const OUT = path.join(__dirname, '_docs');
fs.mkdirSync(OUT, { recursive: true });

const RAISE = /(Above|Up|High|Watch|Wait)\d*$/;

function parsePoses(file) {
  const src = fs.readFileSync(file, 'utf8');
  const out = [];
  const reBlock = /const (KF\d*) = \{([\s\S]*?)\n\};/g;
  let m;
  while ((m = reBlock.exec(src))) {
    const reLine = /^\s*(\w+):\s*\{\s*j1:\s*(-?[\d.]+),\s*j2:\s*(-?[\d.]+),\s*j3:\s*(-?[\d.]+),\s*j5:\s*(-?[\d.]+)\s*\}/gm;
    let n;
    while ((n = reLine.exec(m[2]))) {
      out.push({ key: m[1] + '|' + n[1], table: m[1], name: n[1], j1: +n[2], j2: +n[3], j3: +n[4], j5: +n[5] });
    }
  }
  return out;
}

(async () => {
  const nowPoses = parsePoses(path.join(ROOT, 'js/flowaction.js'));
  const oldPoses = parsePoses(path.join(ROOT, 'js/flowaction.js.bak123'));
  const oldMap = new Map(oldPoses.map(p => [p.key, p]));
  const targets = nowPoses.filter(p => RAISE.test(p.name) && oldMap.has(p.key));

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
  await pg.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1.3 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  /* 碰撞比对 */
  const cmp = await pg.evaluate((targets, oldList) => {
    const oldMap = new Map(oldList.map(p => [p.key, p]));
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction, root = v.root;
    const isArm = o => { for (let p = o; p; p = p.parent) if (/^RIG_J/.test(p.name || '')) return true; return false; };
    const PROPS = /补_夹爪|补_吸盘|^盒|盒盖|芯片|散热器|胶线|气浪|扫描|识别框|工件/;
    const armMeshes = [], statMeshes = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      if (isArm(o)) armMeshes.push(o);
      else if (!PROPS.test(o.name || '')) statMeshes.push(o);
    });

    const _b = new THREE.Box3();
    function boxes(list) {
      return list.map(o => {
        const b = new THREE.Box3().setFromObject(o);
        return { n: o.name, b };
      });
    }
    function pairs() {
      const A = boxes(armMeshes), S = boxes(statMeshes), hit = new Map();
      for (const a of A) {
        for (const s of S) {
          if (!a.b.intersectsBox(s.b)) continue;
          const ix = Math.min(a.b.max.x, s.b.max.x) - Math.max(a.b.min.x, s.b.min.x);
          const iy = Math.min(a.b.max.y, s.b.max.y) - Math.max(a.b.min.y, s.b.min.y);
          const iz = Math.min(a.b.max.z, s.b.max.z) - Math.max(a.b.min.z, s.b.min.z);
          const pen = Math.min(ix, iy, iz) * 419.1;      // mm
          if (pen > 2) hit.set(a.n + ' × ' + s.n, pen);
        }
      }
      return hit;
    }

    const rows = [];
    for (const p of targets) {
      const oldP = oldMap.get(p.key);
      const set = q => { fa.setPose(q); root.updateMatrixWorld(true); };
      set(p); const now = pairs();
      set(oldP); const before = pairs();
      set(p);
      const added = [...now.entries()]
        .filter(([k]) => !before.has(k))
        .sort((a, b) => b[1] - a[1])
        .map(([k, pen]) => k + '  ' + pen.toFixed(0) + 'mm');
      rows.push({
        name: p.name, table: p.table,
        nowCount: now.size, oldCount: before.size,
        added: added.slice(0, 6),
      });
    }
    return rows;
  }, targets, oldPoses);

  let bad = 0;
  for (const r of cmp) {
    const flag = r.added.length ? '⚠' : '✓';
    if (r.added.length) bad++;
    console.log(`${flag} ${r.table}/${r.name.padEnd(13)} 干涉对 旧 ${r.oldCount} → 新 ${r.nowCount}`
      + (r.added.length ? '   新增：\n     ' + r.added.join('\n     ') : ''));
  }
  console.log(bad ? `⚠ ${bad} 个姿态出现新增干涉（需人工确认是否属实）` : '✓ 无新增干涉');

  /* 代表姿态出图 */
  const shots = [
    { key: 'KF|srcAbove', tag: 'lift_srcAbove' },
    { key: 'KF|toolAbove', tag: 'lift_toolAbove' },
    { key: 'KF|beltAbove', tag: 'lift_beltAbove' },
  ];
  for (const s of shots) {
    const p = targets.find(t => t.key === s.key) || nowPoses.find(t => t.key === s.key);
    await pg.evaluate((p) => {
      const fa = window.__twin.flowAction;
      fa.setPose(p);
      fa.setGripMounted(true);
      window.__twin.root.updateMatrixWorld(true);
    }, p);
    await new Promise(r => setTimeout(r, 500));
    await pg.screenshot({ path: path.join(OUT, s.tag + '.png') });
  }
  console.log('出图：' + shots.map(s => s.tag).join(' / '));
  console.log('页面错误：' + (errs.length ? errs.join(' | ') : '无'));

  await browser.close();
  server.close();
})().catch(e => { console.error('失败：' + e.message); process.exit(1); });
