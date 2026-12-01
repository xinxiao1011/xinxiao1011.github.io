/* 第144轮：量场景与设备尺寸，为实验室场景定尺寸 */
const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:600000});
 const pg=await b.newPage(); await pg.setViewport({width:1500,height:860});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 const out=await pg.evaluate(()=>{
  const T=window.__THREE, v=window.__twin;
  const f=n=>n.toFixed(3);
  const bb=o=>{const x=new T.Box3().setFromObject(o);return {min:x.min.toArray().map(f),max:x.max.toArray().map(f),size:x.getSize(new T.Vector3()).toArray().map(f)};};
  const root=bb(v.root);
  /* 顶级台体件 */
  const tops=[];
  v.root.children.forEach(o=>{ if(!o.isMesh&&!o.isGroup) return;
    const n=o.name||o.userData.cn||'?';
    const x=new T.Box3().setFromObject(o); if(x.isEmpty()) return;
    tops.push({n,min:x.min.toArray().map(f),max:x.max.toArray().map(f)}); });
  /* 相机 */
  const cam={pos:v.camera.position.toArray().map(f),tgt:v.controls.target.toArray().map(f),fov:v.camera.fov};
  return {root,cam,topsCount:tops.length,tops:tops.slice(0,40),
    grid:v.grid?{n:v.grid.name,visible:v.grid.visible}:null,
    sceneKids:v.scene.children.map(o=>o.type+':'+(o.name||''))};
 });
 console.log('ROOT', JSON.stringify(out.root));
 console.log('CAM', JSON.stringify(out.cam));
 console.log('SCENE', JSON.stringify(out.sceneKids));
 console.log('TOPS', out.topsCount);
 out.tops.forEach(t=>console.log(' ',t.n.padEnd(26),JSON.stringify(t.min),JSON.stringify(t.max)));
 console.log('ERR', errs.join('|')||'none');
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
