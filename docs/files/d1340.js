/* 量标识带在默认机位下的屏幕范围，与大屏/视觉面板是否打架 */
const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:600000});
 const pg=await b.newPage(); await pg.setViewport({width:1600,height:900});
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:240000});
 await new Promise(r=>setTimeout(r,2000));
 const out=await pg.evaluate(()=>{
  const T=window.__THREE, v=window.__twin;
  const st=v.stage.getBoundingClientRect();
  const proj=(x,y,z)=>{ const p=new T.Vector3(x,y,z).project(v.camera);
    return [Math.round(st.left+(p.x*0.5+0.5)*st.width), Math.round(st.top+(-p.y*0.5+0.5)*st.height)]; };
  const sign=v.lab.group.getObjectByName('LAB_标识');
  const scr=v.lab.group.getObjectByName('LAB_大屏');
  const vpEl=document.querySelector('.vp');
  const vp=vpEl?vpEl.getBoundingClientRect():null;
  const boxOf=(m)=>{ const bb=new T.Box3().setFromObject(m); return {min:bb.min.toArray().map(n=>+n.toFixed(2)),max:bb.max.toArray().map(n=>+n.toFixed(2))}; };
  return {
   stage:[Math.round(st.left),Math.round(st.top),Math.round(st.width),Math.round(st.height)],
   signTL:proj(-2.71,4.11,-5.19), signBR:proj(1.47,3.41,-5.19),
   scrTL:proj(1.63,3.12,-5.16), scrBR:proj(3.57,1.92,-5.16),
   vp: vp?[Math.round(vp.left),Math.round(vp.top),Math.round(vp.width),Math.round(vp.height)]:null,
   signBox:boxOf(sign), scrBox:boxOf(scr),
  };
 });
 console.log(JSON.stringify(out,null,1));
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
