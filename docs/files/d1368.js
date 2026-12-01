/* 第 150 轮 · 铝型材渲染前置探查
   输出：柜体/设备各部件的材质名、几何属性（uv / normal / 顶点数）、世界包围盒，
   以及当前基线近景截图（未改材质）。 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round150/';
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
  const logs = [];
  pg.on('console', m => logs.push(m.text()));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 3000));

  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const out = { total: 0, buckets: {}, meshes: [] };
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      const m = o.material;
      if (!m || !(m.name || '').includes('柜体')) return;
      out.total++;
      const g = o.geometry;
      const bb = new T.Box3().setFromObject(o);
      const sz = bb.getSize(new T.Vector3());
      const c = bb.getCenter(new T.Vector3());
      const key = m.name;
      const bk = out.buckets[key] || (out.buckets[key] = {
        n: 0, verts: 0, hasUV: 0, hasNormal: 0, mats: [],
      });
      bk.n++;
      bk.verts += (g.attributes.position ? g.attributes.position.count : 0);
      if (g.attributes.uv) bk.hasUV++;
      if (g.attributes.normal) bk.hasNormal++;
      bk.mats.push({
        name: m.name, type: m.type,
        color: m.color ? '#' + m.color.getHexString() : null,
        roughness: m.roughness, metalness: m.metalness,
        envMapIntensity: m.envMapIntensity,
        emissive: m.emissive ? '#' + m.emissive.getHexString() : null,
        emissiveIntensity: m.emissiveIntensity,
        map: !!m.map, roughMap: !!m.roughnessMap, normalMap: !!m.normalMap,
      });
      if (out.meshes.length < 40) {
        out.meshes.push({
          name: o.name, mat: m.name, verts: g.attributes.position ? g.attributes.position.count : 0,
          uv: !!g.attributes.uv, uvCount: g.attributes.uv ? g.attributes.uv.count : 0,
          size: [+sz.x.toFixed(3), +sz.y.toFixed(3), +sz.z.toFixed(3)],
          center: [+c.x.toFixed(3), +c.y.toFixed(3), +c.z.toFixed(3)],
        });
      }
    });
    return out;
  });
  console.log(JSON.stringify(info.buckets, null, 1));
  console.log('--- meshes sample ---');
  console.log(JSON.stringify(info.meshes.slice(0, 18), null, 1));
  fs.writeFileSync(OUT + 'probe150a.json', JSON.stringify(info, null, 1));

  // 基线截图：默认视角 + 端面 + 抽屉侧近景
  await pg.screenshot({ path: OUT + 'a0_default.png' });
  await pg.evaluate(() => {
    document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.lb-layer').forEach(e => e.style.display = 'none');
    const s = document.getElementById('stage'); s.style.gridColumn = '1 / -1'; s.style.gridRow = '1 / -1';
    document.getElementById('app').style.gridTemplateColumns = '1fr';
    window.dispatchEvent(new Event('resize'));
  });
  const cam = async (p, t, f, name) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, T = window.__THREE;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.up.set(0, 1, 0);
      v.camera.position.set(p[0], p[1], p[2]);
      v.camera.fov = f; v.camera.near = 0.03; v.camera.far = 3000;
      v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
      v.camera.updateMatrixWorld(true);
    }, p, t, f);
    await new Promise(r => setTimeout(r, 600));
    await pg.screenshot({ path: OUT + name + '.png' });
  };
  await cam([3.9, 1.05, 5.1], [0.6, 0.95, 1.9], 34, 'a1_end');     // 橙端面
  await cam([5.4, 1.15, 0.2], [1.3, 0.95, -1.4], 36, 'a2_drawer'); // 抽屉侧
  await cam([2.6, 1.35, -3.4], [0.25, 0.8, 0.4], 40, 'a3_body');   // 背面/整体
  await cam([3.2, 1.9, 3.2], [0.2, 0.9, 0.2], 42, 'a4_iso');
  fs.writeFileSync(OUT + 'console.txt', logs.join('\n'));
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
