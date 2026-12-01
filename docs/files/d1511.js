/* 第 163 轮 e：芯片台顶面 2D 高度图 —— 定位六个坑位 */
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

    // 扫描范围：local x 0.55~0.80, local z 0.235~0.54，只统计朝上面（y>0.99）
    const gx=50, gz=60;
    const map = []; // [gz][gx] = 最高 y
    for (let i=0;i<gz;i++){ map.push(new Array(gx).fill(0)); }
    const triCount = idx ? idx.count/3 : pos.count/3;
    for (let t=0;t<triCount;t++){
      const i0=idx?idx.getX(t*3):t*3, i1=idx?idx.getX(t*3+1):t*3+1, i2=idx?idx.getX(t*3+2):t*3+2;
      vA.fromBufferAttribute(pos,i0);vB.fromBufferAttribute(pos,i1);vC.fromBufferAttribute(pos,i2);
      const n = vB.clone().sub(vA).cross(vC.clone().sub(vA)); n.normalize();
      if (n.y < 0.5) continue; // 只朝上
      const cy=(vA.y+vB.y+vC.y)/3;
      if (cy < 0.99) continue;
      const cx=(vA.x+vB.x+vC.x)/3, cz=(vA.z+vB.z+vC.z)/3;
      if (cx<0.55||cx>0.80||cz<0.235||cz>0.54) continue;
      const gi = Math.floor((cx-0.55)/0.25*gx), gj = Math.floor((cz-0.235)/0.305*gz);
      if (gi<0||gi>=gx||gj<0||gj>=gz) continue;
      if (cy > map[gj][gi]) map[gj][gi] = cy;
    }
    // 输出字符高度图（用字符表示高度：>=1.007 芯片顶=#, 1.004~1.007 凸台=., <1.004 低=空格）
    let rows=[];
    for (let j=0;j<gz;j++){
      let line='';
      for (let i=0;i<gx;i++){
        const h=map[j][i];
        if (h>=1.0065) line+='#';        // 芯片顶
        else if (h>=1.004) line+='.';    // 凸台面
        else if (h>=0.995) line+='+';    // 半高
        else line+=' ';                   // 低/空
      }
      rows.push(line);
    }
    // 标注 z 刻度
    return { zStart: 0.235, zEnd: 0.54, xStart: 0.55, xEnd: 0.80, map: rows };
  });
  console.log('local x: 0.55 -> 0.80  (左->右)');
  console.log('local z: 0.235 -> 0.54 (上->下)');
  console.log('图例: # 芯片顶(>=1.0065)  . 凸台面(>=1.004)  + 半高  空格=低');
  info.map.forEach((r,i)=>{ console.log(String((0.235 + (i+0.5)*0.305/60).toFixed(3)).padStart(6) + ' |' + r + '|'); });
  await b.close();
})();
