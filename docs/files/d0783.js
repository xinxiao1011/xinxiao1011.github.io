// 数值 IK：新流程「吸取夹爪部件→夹第三个盒子→传送带识别→固定台→放回夹爪」全关键帧
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9207,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9207/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>{const v=window.__twin;v.setAnimationPlaying(false);if(v.mixer)v.mixer.setTime(0);});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(4);
  const AX={X:new THREE.Vector3(1,0,0),Y:new THREE.Vector3(0,1,0),Z:new THREE.Vector3(0,0,1)};
  const rigs={};for(let i=1;i<=6;i++)rigs['J'+i]=v.root.getObjectByName('RIG_J'+i);
  const tip1=v.root.getObjectByName('补_夹爪_爪头1');const tipm=v.root.getObjectByName('补_夹爪_爪头-1');
  function setJoints(j1,j2,j3,j5,j4=0,j6=0){
    rigs.J1.quaternion.setFromAxisAngle(AX.Y,j1);rigs.J2.quaternion.setFromAxisAngle(AX.X,j2);
    rigs.J3.quaternion.setFromAxisAngle(AX.X,j3);rigs.J5.quaternion.setFromAxisAngle(AX.X,j5);
    rigs.J4.quaternion.setFromAxisAngle(AX.Z,j4);rigs.J6.quaternion.setFromAxisAngle(AX.Z,j6);v.root.updateMatrixWorld(true);
  }
  function gripPoint(){const c1=new THREE.Box3().setFromObject(tip1).getCenter(new THREE.Vector3());const c2=new THREE.Box3().setFromObject(tipm).getCenter(new THREE.Vector3());return c1.add(c2).multiplyScalar(0.5);}
  function ik(target,label){
    let best={cost:Infinity};const N1=120,N2=50,N3=50;
    for(let a=0;a<N1;a++){const j1=-Math.PI+a/N1*2*Math.PI;
      for(let bb=0;bb<N2;bb++){const j2=-1.8+bb/N2*3.6;
        for(let cc=0;cc<N3;cc++){const j3=-1.8+cc/N3*3.6;
          setJoints(j1,j2,j3,Math.PI/2-j2-j3);const g=gripPoint();
          const d2=(g.x-target[0])**2+(g.y-target[1])**2+(g.z-target[2])**2;
          if(d2<best.cost)best={cost:d2,j1,j2,j3};}}}
    for(let it=0;it<3;it++){const step=[0.06,0.03,0.015][it];
      for(const dj1 of[-step,0,step])for(const dj2 of[-step,0,step])for(const dj3 of[-step,0,step]){
        const j1=best.j1+dj1,j2=best.j2+dj2,j3=best.j3+dj3;setJoints(j1,j2,j3,Math.PI/2-j2-j3);
        const g=gripPoint();const d2=(g.x-target[0])**2+(g.y-target[1])**2+(g.z-target[2])**2;
        if(d2<best.cost)best={cost:d2,j1,j2,j3};}}
    const j5=Math.PI/2-best.j2-best.j3;setJoints(best.j1,best.j2,best.j3,j5);const g=gripPoint();
    L.push(`${label} err=${Math.sqrt(best.cost).toFixed(4)} j1=${f(best.j1)} j2=${f(best.j2)} j3=${f(best.j3)} j5=${f(j5)}`);
    L.push(`  grip=(${f(g.x)},${f(g.y)},${f(g.z)}) target=(${f(target[0])},${f(target[1])},${f(target[2])})`);
    return {j1:best.j1,j2:best.j2,j3:best.j3,j5};
  }
  /* 【第 66 轮】落位高度全部按「射线实测支撑面」重算：
   *   SRC  盒子台 工装142 定位凸台顶 2.1823
   *   BELT 传送带台面（工作台_台面04）2.0088
   *   FIX  固定台 工装45 内腔底    2.0100
   * box 局部：盒底 = 原点 −0.0585，盒顶 = 原点 +0.0785（总高 0.137）
   * 盒子相对指尖中点下挂 GRIP_DROP=0.062（避免盒顶被吸进腕部本体）
   * → 指尖落点 = 支撑面 + 0.0585 + 0.062 = 支撑面 + 0.1205
   */
  const BOX_BOTTOM_OFF=0.0585, GRIP_DROP=0.062;
  const SEAT={SRC:2.1823, BELT:2.0088, FIX:2.0100};
  const ABOVE=0.28;
  const toolGrip=[-0.193,1.868,0.959];
  const toolAbove=[-0.193,1.868+0.30,0.959];
  const src=[-0.0802, SEAT.SRC+BOX_BOTTOM_OFF+GRIP_DROP, -1.2356];
  const srcAbove=[-0.0802, SEAT.SRC+BOX_BOTTOM_OFF+GRIP_DROP+ABOVE, -1.2356];
  const belt=[0.961, SEAT.BELT+BOX_BOTTOM_OFF+GRIP_DROP, 0.760];
  const beltAbove=[0.961, SEAT.BELT+BOX_BOTTOM_OFF+GRIP_DROP+ABOVE, 0.760];
  const fix=[0.4165, SEAT.FIX+BOX_BOTTOM_OFF+GRIP_DROP, 0.1233];
  const fixAbove=[0.4165, SEAT.FIX+BOX_BOTTOM_OFF+GRIP_DROP+ABOVE, 0.1233];
  const P={};
  P.tool_above=ik(toolAbove,'TOOL_ABOVE');P.tool_grip=ik(toolGrip,'TOOL_GRIP ');
  P.src_above=ik(srcAbove,'SRC_ABOVE ');P.src_grip=ik(src,'SRC_GRIP  ');
  P.belt_above=ik(beltAbove,'BELT_ABOVE');P.belt_grip=ik(belt,'BELT_GRIP ');
  P.fix_above=ik(fixAbove,'FIX_ABOVE ');P.fix_grip=ik(fix,'FIX_GRIP  ');
  L.push('=== KEYFRAMES ===');
  const kf={
    rest:{j1:0.2098,j2:-0.2738,j3:0.6670,j5:1.1776},
    tool_above:{j1:P.tool_above.j1,j2:P.tool_above.j2,j3:P.tool_above.j3,j5:P.tool_above.j5},
    tool_grip:{j1:P.tool_grip.j1,j2:P.tool_grip.j2,j3:P.tool_grip.j3,j5:P.tool_grip.j5},
    src_above:{j1:P.src_above.j1,j2:P.src_above.j2,j3:P.src_above.j3,j5:P.src_above.j5},
    src_grip:{j1:P.src_grip.j1,j2:P.src_grip.j2,j3:P.src_grip.j3,j5:P.src_grip.j5},
    belt_above:{j1:P.belt_above.j1,j2:P.belt_above.j2,j3:P.belt_above.j3,j5:P.belt_above.j5},
    belt_grip:{j1:P.belt_grip.j1,j2:P.belt_grip.j2,j3:P.belt_grip.j3,j5:P.belt_grip.j5},
    fix_above:{j1:P.fix_above.j1,j2:P.fix_above.j2,j3:P.fix_above.j3,j5:P.fix_above.j5},
    fix_grip:{j1:P.fix_grip.j1,j2:P.fix_grip.j2,j3:P.fix_grip.j3,j5:P.fix_grip.j5},
  };
  L.push(JSON.stringify(kf,null,0));
  return L.join('\n');
});
fs.writeFileSync(path.join(ROOT,'_checks/ik_flow2.txt'),out);
console.log(out);await b.close();server.close();})();
