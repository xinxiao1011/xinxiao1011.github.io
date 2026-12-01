/* round119_probe_cam.js —— 实测「摄像头（工作台_工装67）」的真实形态
 *
 * 目的：上一轮我把「工装67 的 AABB」当成一根实心立柱，据此把盒子搬到了方形区域。
 * 用户指出盒子应该照旧放在摄像头下方。所以必须搞清楚：
 *   1. 工装67 到底是「立柱 + 支架 + 相机本体」的哪几段，各自在什么高度；
 *   2. 相机本体的镜头轴线落在哪个 x / z（这才是「正下方」的定义）；
 *   3. 盒子（含法兰 Φ158.5）在镜头轴线处会不会碰到柱子。
 *
 * 输出：逐 y 切片的 ASCII 占据图（x 横向、z 纵向），以及切片包围盒。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), os = require('os');
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  let b = null;
  try {
    b = await puppeteer.launch({
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      headless: 'new', protocolTimeout: 300000,
      userDataDir: path.join(os.tmpdir(), 'wb_cam_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
    });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1440, height: 900 });
    await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
    await wait(800);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin;
      v.scene.updateMatrixWorld(true);

      /* ---------- 1. 找出所有可能属于摄像头的网格（含被合并后隐藏的原件） ---------- */
      const cands = [];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        const nm = o.name || '';
        if (/工装67|摄像头/.test(nm)) cands.push(o);
      });

      const meshes = cands.map(o => {
        o.updateWorldMatrix(true, false);
        const pos = o.geometry.attributes.position;
        const m = o.matrixWorld;
        const bb = new T.Box3();
        const p = new T.Vector3();
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(m);
          bb.expandByPoint(p);
        }
        return {
          name: o.name, visible: o.visible, tris: pos.count / 3,
          bb: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(n => +n.toFixed(4)),
          obj: o,
        };
      });

      /* ---------- 2. 逐 y 切片：ASCII 占据图 ---------- */
      // 视野范围：x 0.60~1.30、z 0.55~1.10，格 15 mm
      const X0 = 0.60, X1 = 1.30, Z0 = 0.55, Z1 = 1.10, CELL = 0.015;
      const NX = Math.round((X1 - X0) / CELL), NZ = Math.round((Z1 - Z0) / CELL);
      const bands = [[1.60, 1.90], [1.90, 2.05], [2.05, 2.20], [2.20, 2.40], [2.40, 2.60],
                     [2.60, 2.75], [2.75, 2.90], [2.90, 3.05], [3.05, 3.20]];

      const maps = bands.map(([y0, y1]) => {
        const g = Array.from({ length: NZ }, () => new Array(NX).fill(0));
        const p = new T.Vector3();
        for (const mm of meshes) {
          const pos = mm.obj.geometry.attributes.position;
          const m = mm.obj.matrixWorld;
          for (let i = 0; i < pos.count; i++) {
            p.fromBufferAttribute(pos, i).applyMatrix4(m);
            if (p.y < y0 || p.y > y1) continue;
            const ix = Math.floor((p.x - X0) / CELL), iz = Math.floor((p.z - Z0) / CELL);
            if (ix < 0 || ix >= NX || iz < 0 || iz >= NZ) continue;
            g[iz][ix] = 1;
          }
        }
        return { y0, y1, g };
      });

      const render = ({ y0, y1, g }) => {
        const lines = [`--- y ${y0.toFixed(2)} ~ ${y1.toFixed(2)} ---`];
        // 表头：x 坐标刻度
        let hdr = '      ';
        for (let ix = 0; ix < NX; ix += 2) hdr += String(Math.round((X0 + ix * CELL) * 100)).padStart(3, ' ');
        lines.push(hdr);
        for (let iz = NZ - 1; iz >= 0; iz--) {
          let row = String(Math.round((Z0 + iz * CELL) * 100)).padStart(4, ' ') + ' |';
          for (let ix = 0; ix < NX; ix++) row += g[iz][ix] ? '#' : '.';
          lines.push(row);
        }
        return lines.join('\n');
      };

      /* ---------- 3. 扫描区内其它零件（可能是别的设备） ---------- */
      const rx = [0.78, 1.32], rz = [0.58, 1.02], ry = [1.95, 2.60];
      const near = [];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        const nm = o.name || '';
        if (/^BATCH_|^LABEL_|^FLOW_/.test(nm)) return;
        o.updateWorldMatrix(true, false);
        const pos = o.geometry.attributes.position;
        const bb = new T.Box3(); const p = new T.Vector3();
        for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); bb.expandByPoint(p); }
        const m = bb.min, M = bb.max;
        if (M.x < rx[0] || m.x > rx[1] || M.z < rz[0] || m.z > rz[1] || M.y < ry[0] || m.y > ry[1]) return;
        near.push({ name: nm, vis: o.visible, bb: [m.x, m.y, m.z, M.x, M.y, M.z].map(n => +n.toFixed(3)) });
      });

      return {
        meshes: meshes.map(({ obj, ...r }) => r),
        maps: maps.map(render),
        near,
      };
    });

    console.log('=== 匹配到的网格 ===');
    for (const m of out.meshes) console.log(JSON.stringify(m));
    console.log('\n=== 扫描区 (x 0.78~1.32 / z 0.58~1.02 / y 1.95~2.60) 内的零件 ===');
    for (const n of out.near) console.log(JSON.stringify(n));
    console.log('\n' + out.maps.join('\n\n'));
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } }
})();
