/* 第 163 轮 d：局部坐标下分析上层台六个凸台坑位 */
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
    const out = {};
    const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();

    // 上层台：世界 y 2.378~2.39 → 局部 y = (2.378+0.02)/2.386 ≈ 1.005；(2.39+0.02)/2.386 ≈ 1.010
    // 收集局部 y 在 0.99~1.01 的朝上面（凸台顶面 + 芯片顶面）
    const faces = [];
    const triCount = idx ? idx.count/3 : pos.count/3;
    for (let t=0;t<triCount;t++){
      const i0=idx?idx.getX(t*3):t*3, i1=idx?idx.getX(t*3+1):t*3+1, i2=idx?idx.getX(t*3+2):t*3+2;
      vA.fromBufferAttribute(pos,i0);vB.fromBufferAttribute(pos,i1);vC.fromBufferAttribute(pos,i2);
      const n = vB.clone().sub(vA).cross(vC.clone().sub(vA));
      const area = n.length()*0.5; n.normalize();
      if (n.y > 0.5) {
        const cy=(vA.y+vB.y+vC.y)/3;
        if (cy > 0.99) {
          faces.push({ y:cy, x:(vA.x+vB.x+vC.x)/3, z:(vA.z+vB.z+vC.z)/3, area });
        }
      }
    }
    // 按高度分桶
    const yb = {};
    for (const f of faces){ const k=f.y.toFixed(3); (yb[k]=yb[k]||{n:0,area:0,xs:[],zs:[]}); yb[k].n++; yb[k].area+=f.area; yb[k].xs.push(f.x); yb[k].zs.push(f.z); }
    out.yBuckets = Object.keys(yb).sort().map(k=>({y:k,n:yb[k].n,area:+yb[k].area.toFixed(4),x:[+Math.min(...yb[k].xs).toFixed(4),+Math.max(...yb[k].xs).toFixed(4)],z:[+Math.min(...yb[k].zs).toFixed(4),+Math.max(...yb[k].zs).toFixed(4)]}));

    // 凸台面（芯片顶 1.006~1.008；凸台面应该略低，约 1.004~1.006）。分开聚类
    // 先看 y 1.004~1.006 的凸台面
    const pocket = faces.filter(f=>f.y>1.003 && f.y<1.006);
    const cells=[];
    for(const f of pocket){
      let found=null;
      for(const c of cells){ if(Math.abs(c.x-f.x)<0.02 && Math.abs(c.z-f.z)<0.02){found=c;break;} }
      if(found){found.n++;found.x=(found.x*found.n+f.x)/(found.n+1);found.z=(found.z*found.n+f.z)/(found.n+1);}
      else cells.push({x:f.x,z:f.z,n:1});
    }
    out.pocketCells = cells.map(c=>({x:+c.x.toFixed(4),z:+c.z.toFixed(4),n:c.n})).sort((a,b)=>a.z-b.z||a.x-b.x);

    // 芯片顶面 y 1.006~1.009
    const chipTop = faces.filter(f=>f.y>1.006 && f.y<1.009);
    const cc=[];
    for(const f of chipTop){
      let found=null;
      for(const c of cc){ if(Math.abs(c.x-f.x)<0.02 && Math.abs(c.z-f.z)<0.02){found=c;break;} }
      if(found){found.n++;found.x=(found.x*found.n+f.x)/(found.n+1);found.z=(found.z*found.n+f.z)/(found.n+1);}
      else cc.push({x:f.x,z:f.z,n:1});
    }
    out.chipTopCells = cc.map(c=>({x:+c.x.toFixed(4),z:+c.z.toFixed(4),n:c.n})).sort((a,b)=>a.z-b.z||a.x-b.x);

    return out;
  });
  console.log(JSON.stringify(info, null, 2));
  await b.close();
})();
