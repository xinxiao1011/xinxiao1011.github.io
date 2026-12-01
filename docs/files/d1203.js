// 全流程 18 段逐帧扫描：FLOW_BOX / FLOW_TOOL 各件 与 场景其余部件 的 AABB 穿插量。
// 只报「可见 mesh」，跳过 FLOW_* 自身与盒台上那只静止盒子。
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9234, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9234/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));

  const res = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
    const f = (x, n = 1) => (+x).toFixed(n);

    // 预先收集场景 mesh 列表
    const meshes = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      const nm = o.name || '';
      if (/^FLOW_/.test(nm)) return;
      if (/^补_盒台盒子/.test(nm)) return;
      if (/^补_夹爪/.test(nm)) return;           // 腕部夹爪（已隐藏，但仍遍历）
      meshes.push(o);
    });

    const bbOf = (o, out) => {
      const g = o.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox;
      out.makeEmpty();
      const m = o.matrixWorld, vv = new THREE.Vector3();
      for (const ix of [0, 1]) for (const iy of [0, 1]) for (const iz of [0, 1]) {
        vv.set(ix ? bb.max.x : bb.min.x, iy ? bb.max.y : bb.min.y, iz ? bb.max.z : bb.min.z).applyMatrix4(m);
        out.expandByPoint(vv);
      }
      return out;
    };

    const targets = () => {
      const L = [];
      const box = fa.box;
      if (box && box.visible) {
        for (const c of box.children) if (c.isMesh) L.push({ name: 'FLOW_BOX', o: c, root: box });
      }
      if (fa.tool && fa.tool.visible) {
        fa.tool.traverse(o => {
          if (o.isMesh) {
            const pr = o.geometry.parameters || {};
            const dim = pr.width ? Math.round(pr.width * 1000) + 'x' + Math.round(pr.height * 1000) : '?';
            L.push({ name: 'TOOL_' + (o.name || o.parent.name) + '[' + dim + ']', o, root: fa.tool });
          }
        });
      }
      return L;
    };

    const tA = new THREE.Box3(), tB = new THREE.Box3(), tI = new THREE.Box3();
    const scan = (label) => {
      v.scene.updateMatrixWorld(true);
      const hits = [];
      for (const t of targets()) {
        bbOf(t.o, tA);
        for (const m of meshes) {
          if (!m.visible) continue;
          // 跳过自身父子链（含 FLOW_BOX / FLOW_TOOL 整棵子树）
          let p = m, self = false;
          while (p) { if (p === t.root) { self = true; break; } p = p.parent; }
          if (self) continue;
          bbOf(m, tB);
          if (!tA.intersectsBox(tB)) continue;
          tI.copy(tA).intersect(tB);
          const vol = (tI.max.x - tI.min.x) * (tI.max.y - tI.min.y) * (tI.max.z - tI.min.z) * 1e9;
          if (vol > 30) hits.push({ part: t.name, scene: m.name || '(无名)', vol });
        }
      }
      hits.sort((a, b) => b.vol - a.vol);
      return { label, hits };
    };

    // 直接驱动真实流程（不改动行为），按帧采样
    fa.trigger();
    const report = [];
    let guard = 0, lastSeg = -1, frames = 0;
    while (fa.active && guard++ < 4000) {
      fa.update(1 / 60);
      if (fa.seg !== lastSeg || frames % 12 === 0) {
        const r = scan('seg' + fa.seg);
        if (r.hits.length) report.push(r);
      }
      lastSeg = fa.seg; frames++;
    }

    // 归并：每段只留前 4 条最大的
    const bySeg = new Map();
    for (const r of report) {
      if (!bySeg.has(r.label)) bySeg.set(r.label, new Map());
      const mp = bySeg.get(r.label);
      for (const h of r.hits) {
        const k = h.part + ' × ' + h.scene;
        if (!mp.has(k) || mp.get(k) < h.vol) mp.set(k, h.vol);
      }
    }
    const out = [`帧数=${frames}  段数=${fa.seg}  cycle=${fa.cycleCount}`];
    for (const [seg, mp] of [...bySeg.entries()].sort()) {
      const list = [...mp.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
      out.push(`${seg}: `);
      for (const [k, vol] of list) out.push(`   ${k}  → ${f(vol)} mm³`);
    }
    if (!bySeg.size) out.push('未发现任何 >30 mm³ 的穿插');
    return out.join('\n');
  });
  console.log(res);
  await b.close(); server.close();
})();
