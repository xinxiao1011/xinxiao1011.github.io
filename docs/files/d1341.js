/* 用标识/大屏自身包围盒投影，复核与视觉面板是否重叠 */
const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:600000});
 const pg=await b.newPage(); await pg.setViewport({width:1600,height:900});
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:240000});
 await new Promise(r=>setTimeout(r,2000));
 const out=await pg.evaluate(()=>{
  const T=window.__THREE, v=window.__twin, st=v.stage.getBoundingClientRect();
  const proj=(x,y,z)=>{ const p=new T.Vector3(x,y,z).project(v.camera);
    return [Math.round(st.left+(p.x*0.5+0.5)*st.width), Math.round(st.top+(-p.y*0.5+0.5)*st.height)]; };
  const rect=(obj)=>{ const bb=new T.Box3().setFromObject(obj);
    const a=proj(bb.min.x,bb.max.y,bb.min.z), b2=proj(bb.max.x,bb.min.y,bb.min.z);
    return [a[0],a[1],b2[0],b2[1]]; };
  const sign=v.lab.group.getObjectByName('LAB_标识');
  const scr=v.lab.group.getObjectByName('LAB_大屏');
  const vpEl=document.querySelector('.vp'); const vp=vpEl.getBoundingClientRect();
  const sr=rect(sign), cr=rect(scr);
  const ovl=(r)=> (r[0]<vp.right && r[2]>vp.left && r[1]<vp.bottom && r[3]>vp.top);
  return {sign:sr, screen:cr, vp:[Math.round(vp.left),Math.round(vp.top),Math.round(vp.right),Math.round(vp.bottom)],
    signOverVp:ovl(sr), screenOverVp:ovl(cr)};
 });
 console.log(JSON.stringify(out));
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
