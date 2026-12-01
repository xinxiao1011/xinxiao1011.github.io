/* 第 151 轮 · 旋转前定点位探查
   目标：① 设备根节点结构（哪些件不在 root 下）② HMI 屏幕世界朝向 ③ 大门方向 ④ 青色展区框归属 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round151/';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 2500));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const bb = o => { const b = new T.Box3().setFromObject(o); const s = b.getSize(new T.Vector3()); const c = b.getCenter(new T.Vector3());
      return { min: b.min.toArray().map(n => +n.toFixed(2)), max: b.max.toArray().map(n => +n.toFixed(2)),
               size: s.toArray().map(n => +n.toFixed(2)), center: c.toArray().map(n => +n.toFixed(2)) }; };
    const meshN = o => { let n = 0; o.traverse(x => { if (x.isMesh) n++; }); return n; };

    const res = { root: null, top: [], hmi: null, door: null, frame: [] };
    const root = v.root;
    res.root = { name: root.name, pos: root.position.toArray().map(n => +n.toFixed(3)),
      rot: [root.rotation.x, root.rotation.y, root.rotation.z].map(n => +n.toFixed(3)),
      scale: root.scale.toArray().map(n => +n.toFixed(4)), meshes: meshN(root), bbox: bb(root),
      parent: root.parent ? root.parent.name || root.parent.type : null };

    // 顶层 children
    for (const c of v.scene.children) {
      res.top.push({ name: c.name || '(anon)', type: c.type, meshes: meshN(c), bbox: meshN(c) ? bb(c) : null });
    }

    // HMI：找出 HMI_PANEL 及其屏幕，算世界法线（matrixWorld 的 z 轴）
    const hp = v.scene.getObjectByName('HMI_PANEL') || v.scene.getObjectByName('HMI');
    if (hp) {
      const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
      hp.matrixWorld.decompose(p, q, s);
      const nrm = new T.Vector3(0, 0, 1).applyQuaternion(q).normalize();
      res.hmi = { name: hp.name, worldPos: p.toArray().map(n => +n.toFixed(3)),
        normal: nrm.toArray().map(n => +n.toFixed(3)), bbox: bb(hp) };
    }
    // 工装71 的包围盒（HMI 台体）
    const w71 = v.scene.getObjectByName('工作台_工装71');
    if (w71) res.hmi71 = { bbox: bb(w71), parent: w71.parent ? w71.parent.name : null };

    // 大门：KX_门框
    const doors = [];
    v.scene.traverse(o => { if (o.isMesh && /门框|门头/.test(o.name || '')) doors.push({ name: o.name, bbox: bb(o) }); });
    res.door = doors.slice(0, 4);

    // 青色发光框 / 围栏
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      const nm = (o.name || '') + '|' + ((m && m.name) || '');
      if (/围栏|展区|框|安全区|地标|光幕/.test(nm)) {
        res.frame.push({ name: o.name, mat: m && m.name, vis: o.visible, bbox: bb(o) });
      }
    });
    res.frame = res.frame.slice(0, 20);
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  fs.writeFileSync(OUT + 'a_structure.json', JSON.stringify(out, null, 1));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
