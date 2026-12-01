/* 第 163 轮 g：沿列扫描，精确定位两行芯片放置位的 z 中心 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const THREE = window.__THREE;
    const stage = v.scene.getObjectByName('工作台_工装02');
    const g = stage.geometry;
    const pos = g.attributes.position;
    const idx = g.index;
    const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();

    // 对每个 local x 列（3列），沿 local z 从 0.235 扫到 0.40，记录凸台面最高 y 分布
    const cols = [0.5995, 0.6785, 0.7586];
    const out = { cols: {} };
    const triCount = idx ? idx.count/3 : pos.count/3;
    for (const cx of cols) {
      const zscan = [];
      for (let zi=0; zi<=66; zi++) {
        const z = 0.235 + zi * 0.0025;  // 0.235 ~ 0.40, 步长 0.0025
        let maxY = 0;
        // 找落在该列（cx±0.02）且 z±0.006 范围内的朝上面最高 y
        for (let t=0;t<triCount;t++){
          const i0=idx?idx.getX(t*3):t*3, i1=idx?idx.getX(t*3+1):t*3+1, i2=idx?idx.getX(t*3+2):t*3+2;
          vA.fromBufferAttribute(pos,i0);vB.fromBufferAttribute(pos,i1);vC.fromBufferAttribute(pos,i2);
          const n = vB.clone().sub(vA).cross(vC.clone().sub(vA)); n.normalize();
          if (n.y < 0.5) continue;
          const ty=(vA.y+vB.y+vC.y)/3;
          if (ty < 0.99) continue;
          const tx=(vA.x+vB.x+vC.x)/3, tz=(vA.z+vB.z+vC.z)/3;
          if (Math.abs(tx-cx) > 0.02) continue;
          if (Math.abs(tz-z) > 0.006) continue;
          if (ty > maxY) maxY = ty;
        }
        zscan.push(maxY);
      }
      out.cols[cx] = zscan;
    }
    // 也扫描 z 边界：芯片台整体在 local z 的凸台面分布（所有 x）
    return out;
  });
  // 打印每列沿 z 的高度分布（用字符）
  for (const cx of Object.keys(info.cols)) {
    const arr = info.cols[cx];
    let line = '';
    for (let i=0;i<arr.length;i++) {
      const h = arr[i];
      if (h>=1.0065) line += '#';       // 芯片顶
      else if (h>=1.004) line += '.';   // 凸台面
      else if (h>=0.995) line += '+';
      else line += ' ';
    }
    console.log('列 x='+cx+'  (local z 0.235 -> 0.40):');
    console.log('   ' + line);
    // 打印关键高度值
    const key = [];
    for (let i=0;i<arr.length;i++){ if (arr[i]>0) key.push((0.235+i*0.0025).toFixed(3)+':'+arr[i].toFixed(4)); }
    // 找芯片段和凸台段的边界
  }
  await b.close();
})();
