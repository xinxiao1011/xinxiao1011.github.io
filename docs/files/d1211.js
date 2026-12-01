/* round119_solid.js —— 用射线奇偶法打印「摄像头（工作台_工装67）」的实心切面
 *
 * 顶点采样对粗网格无效（工装67 只有 1189 面），改成：对每个采样点从 P 沿 +x 打一条射线，
 * 数与该件三角面的交点个数，奇数 = 在实体内部。逐 y 切面输出 ASCII 图，
 * 这样能直接看出「立柱在哪、支架在哪、相机本体在哪、盒子/法兰能放哪」。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), os = require('os');
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  let b = null;
  try {
    b = await puppeteer.launch({
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      headless: 'new', protocolTimeout: 300000,
      userDataDir: path.join(os.tmpdir(), 'wb_solid_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
    });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1280, height: 800 });
    await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
    await wait(600);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin;
      v.scene.updateMatrixWorld(true);

      const targets = ['工作台_工装67'];
      const tris = [];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        if (targets.indexOf(o.name) < 0) return;
        o.updateWorldMatrix(true, false);
        const pos = o.geometry.attributes.position, idx = o.geometry.index;
        const m = o.matrixWorld, p = new T.Vector3();
        const n = idx ? idx.count : pos.count;
        for (let i = 0; i < n; i += 3) {
          const a = idx ? idx.getX(i) : i, bb = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
          const p0 = p.fromBufferAttribute(pos, a).applyMatrix4(m).clone();
          const p1 = p.fromBufferAttribute(pos, bb).applyMatrix4(m).clone();
          const p2 = p.fromBufferAttribute(pos, c).applyMatrix4(m).clone();
          tris.push([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z]);
        }
      });

      /* 射线 (P, +x) 与该三角面相交？（Möller–Trumbore，取 t > 1e-9） */
      const hitX = (px, py, pz, t) => {
        const [x0, y0, z0, x1, y1, z1, x2, y2, z2] = t;
        const e1x = x1 - x0, e1y = y1 - y0, e1z = z1 - z0;
        const e2x = x2 - x0, e2y = y2 - y0, e2z = z2 - z0;
        // dir = (1,0,0)
        const px_ = -e1z * e2y + e1y * e2z;   // cross(dir, e2).x  → 用 det 法直接算
        const det = e1x * (1 * e2z - 0 * e2y) - e1y * (1 * e2z - 0 * e2x) + e1z * (1 * e2y - 0 * e2x);
        // 上面这行等价于 det = e1 · (d × e2)，d=(1,0,0) → d×e2 = (0*e2z-0*e2y, 0*e2x-1*e2z, 1*e2y-0*e2x) = (0, -e2z, e2y)
        const det2 = e1x * 0 + e1y * (-e2z) + e1z * (e2y);
        if (Math.abs(det2) < 1e-12) return false;
        const inv = 1 / det2;
        const tx = px - x0, ty = py - y0, tz = pz - z0;
        const u = (tx * 0 + ty * (-e2z) + tz * (e2y)) * inv;
        if (u < 0 || u > 1) return false;
        const qx = ty * e1z - tz * e1y;
        const qy = tz * e1x - tx * e1z;
        const qz = tx * e1y - ty * e1x;
        const vv = (qx * 1 + qy * 0 + qz * 0) * inv;
        if (vv < 0 || u + vv > 1) return false;
        const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
        void px_; void det;
        return tt > 1e-9;
      };

      const isIn = (x, y, z) => {
        let c = 0;
        for (let i = 0; i < tris.length; i++) if (hitX(x, y, z, tris[i])) c++;
        return (c & 1) === 1;
      };

      const X0 = 0.66, X1 = 1.26, Z0 = 0.55, Z1 = 0.97, STEP = 0.01;
      const NX = Math.round((X1 - X0) / STEP), NZ = Math.round((Z1 - Z0) / STEP);
      const bands = [2.02, 2.10, 2.20, 2.30, 2.40, 2.55, 2.70, 2.85, 3.00, 3.08];

      const maps = bands.map(y => {
        const rows = [];
        for (let iz = NZ; iz >= 0; iz--) {
          const z = +(Z0 + iz * STEP).toFixed(3);
          let row = '';
          for (let ix = 0; ix <= NX; ix++) {
            const x = +(X0 + ix * STEP).toFixed(3);
            row += isIn(x, y, z) ? '#' : '.';
          }
          rows.push(String(Math.round(z * 100)).padStart(4, ' ') + ' |' + row);
        }
        let hdr = '      ';
        for (let ix = 0; ix <= NX; ix += 5) hdr += String(Math.round((X0 + ix * STEP) * 100)).padStart(5, ' ');
        return `--- y = ${y.toFixed(2)} ---\n` + hdr + '\n' + rows.join('\n');
      });

      return { triCount: tris.length, maps };
    });

    console.log('tris =', out.triCount);
    console.log(out.maps.join('\n\n'));
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } }
})();
