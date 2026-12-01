/* 抬升段横向漂移检查（第 123 轮）
 *   对每一对「取放 ↔ 抬升」采样插值路径，量工具尖相对落点的水平漂移：
 *     · 不带途经点（改前的口径）
 *     · 带竖直途经点（现在的口径，与 update() 的两段插值一致）
 * 重点看前 10~20% 行程 —— 那才是贴近工件、间隙只有零点几毫米的地方。
 * 用法：node tools/qa/check_lift_drift.js
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const PORT = 9425;
const MM = 419.1;

function parsePoses(file) {
  const src = fs.readFileSync(file, 'utf8');
  const out = {};
  const reBlock = /const (KF\d*) = \{([\s\S]*?)\n\};/g;
  let m;
  while ((m = reBlock.exec(src))) {
    const reLine = /^\s*(\w+):\s*\{\s*j1:\s*(-?[\d.]+),\s*j2:\s*(-?[\d.]+),\s*j3:\s*(-?[\d.]+),\s*j5:\s*(-?[\d.]+)\s*\}/gm;
    let n;
    while ((n = reLine.exec(m[2]))) out[m[1] + '|' + n[1]] = { j1: +n[2], j2: +n[3], j3: +n[4], j5: +n[5] };
  }
  return out;
}

(async () => {
  const poses = parsePoses(path.join(ROOT, 'js/flowaction.js'));
  const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '_docs_lift_mid.json'), 'utf8')).poses
    .filter(p => !p.err);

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
  await pg.setViewport({ width: 800, height: 600 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });

  const rows = await pg.evaluate((cfg, poses, MM) => {
    const THREE = window.__THREE, fa = window.__twin.flowAction, rigs = fa.rigs;
    const XAX = new THREE.Vector3(1, 0, 0), YAX = new THREE.Vector3(0, 1, 0);
    const p6 = new THREE.Vector3();
    const fk = (j1, j2, j3, j5) => {
      rigs.J1.quaternion.setFromAxisAngle(YAX, j1);
      rigs.J2.quaternion.setFromAxisAngle(XAX, j2);
      rigs.J3.quaternion.setFromAxisAngle(XAX, j3);
      rigs.J5.quaternion.setFromAxisAngle(XAX, j5);
      rigs.J6.updateWorldMatrix(true, false);
      return p6.setFromMatrixPosition(rigs.J6.matrixWorld).clone();
    };
    const lerpP = (a, b, t) => ({
      j1: a.j1 + (b.j1 - a.j1) * t, j2: a.j2 + (b.j2 - a.j2) * t,
      j3: a.j3 + (b.j3 - a.j3) * t, j5: a.j5 + (b.j5 - a.j5) * t,
    });
    const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    const out = [];
    for (const c of cfg) {
      const key = n => c.table + '|' + n;
      const g = poses[key(c.gripName)], a = poses[key(c.aboveName)];
      const mid = c.skip ? null : poses[key(c.midName)];
      if (!g || !a) { out.push({ label: c.gripName, err: '缺姿态' }); continue; }
      const gp = fk(g.j1, g.j2, g.j3, g.j5);

      const driftAt = (frac, useMid) => {
        // 段：grip -> above（抬升），via = mid
        const p = useMid && mid
          ? (frac < 0.5 ? lerpP(lerpP(g, mid, 0), mid, 1) && lerpP(g, mid, ease(frac / 0.5))
            : lerpP(mid, a, ease((frac - 0.5) / 0.5)))
          : lerpP(g, a, ease(frac));
        const at = fk(p.j1, p.j2, p.j3, p.j5);
        return Math.hypot(at.x - gp.x, at.z - gp.z) * MM;
      };

      let oldMax = 0, newMax = 0;
      for (let i = 0; i <= 40; i++) {
        const f = i / 40 * 0.5;                    // 只看前半个行程（贴近工件的那一段）
        oldMax = Math.max(oldMax, driftAt(f, false));
        newMax = Math.max(newMax, driftAt(f, true));
      }
      out.push({
        label: c.gripName.replace(/(Grip|Drop|Touch|Seat|Out)/g, ''),
        stroke: +((fk(a.j1, a.j2, a.j3, a.j5).y - gp.y) * MM).toFixed(0),
        old10: +driftAt(0.1, false).toFixed(2),
        oldMid: +oldMax.toFixed(2),
        new10: +driftAt(0.1, true).toFixed(2),
        newMid: +newMax.toFixed(2),
        hasMid: !!mid,
      });
    }
    return out;
  }, cfg, poses, MM);

  console.log('落点附近横向漂移（mm）　　　改前 10% / 前段最大　→　加途经点后 10% / 前段最大');
  let worstOld = 0, worstNew = 0;
  for (const r of rows) {
    if (r.err) { console.log(`  ✗ ${r.label} ${r.err}`); continue; }
    worstOld = Math.max(worstOld, r.old10);
    worstNew = Math.max(worstNew, r.new10);
    const flag = r.new10 > 3 ? '⚠' : '✓';
    console.log(`  ${flag} ${r.label.padEnd(12, ' ')} 抬升 ${String(r.stroke).padStart(4)} mm  `
      + `${String(r.old10).padStart(6)} / ${String(r.oldMid).padStart(6)}  →  `
      + `${String(r.new10).padStart(5)} / ${String(r.newMid).padStart(6)}${r.hasMid ? '' : '  (无途经点)'}`);
  }
  console.log(worstNew > 3
    ? `⚠ 加途经点后最近点漂移仍达 ${worstNew.toFixed(2)} mm`
    : `✓ 加途经点后贴件漂移 ≤ ${worstNew.toFixed(2)} mm（改前最大 ${worstOld.toFixed(2)} mm）`);

  await browser.close();
  server.close();
})().catch(e => { console.error('失败：' + e.message); process.exit(1); });
