/* Sentinel-2 L2A from the Microsoft Planetary Computer. Data © Copernicus.
   https://planetarycomputer.microsoft.com/dataset/sentinel-2-l2a#Baseline-Change
   https://sentiwiki.copernicus.eu/web/s2-products
   B02/03/04/08: 10 m; B11 and SCL: 20 m, nearest-neighbour display on 10 m grid.
   No conversion to 30 m Landsat samples is performed here. */
(() => {
 'use strict';
 const pc='https://planetarycomputer.microsoft.com/api/',collection='sentinel-2-l2a',
       bands=['B04','B03','B02','B08','B11','SCL'],width=2307,height=1980,
       bounds=[121.327,23.56,121.553,23.738], yearCache=new Map();
 async function get(path,signal){
   const ctrl=new AbortController(),cancel=()=>ctrl.abort(),t=setTimeout(cancel,60000);
   try{
     if(signal?.aborted)throw signal.reason;
     signal?.addEventListener('abort',cancel,{once:true});
     const r=await fetch(pc+path,{signal:ctrl.signal,credentials:'omit'});
     if(!r.ok)throw Error('Sentinel-2 服務 HTTP '+r.status+' '+(await r.text()).slice(0,130));
     return await (path.startsWith('stac/')?r.json():r.arrayBuffer());
   }catch(e){
     if(signal?.aborted)throw signal.reason;
     if(ctrl.signal.aborted)throw Error('Sentinel-2 影像服務逾時，請重試。');
     throw e;
   }finally{clearTimeout(t);signal?.removeEventListener('abort',cancel)}
 }

 window.listS2=async (year,signal)=>{
   year=Number(year);
   if(!Number.isInteger(year)||year<2016||year>2100)return [];
   if(yearCache.has(year))return yearCache.get(year).slice();
   // Query the central portion to exclude adjacent granules with no data in the town.
   const params=new URLSearchParams({collections:collection,bbox:'121.42,23.625,121.439,23.655',limit:'500',
     datetime:year+'-01-01T00:00:00Z/'+year+'-12-31T23:59:59Z'});
   const result=await get('stac/v1/search?'+params,signal),daily=new Map();
   for(const {id,properties:p,assets} of result.features){
     if(!bands.every(x=>assets?.[x])||!p.datetime)continue;
     const date=new Date(Date.parse(p.datetime)+8*3600000).toISOString().slice(0,10);
     if(+date.slice(0,4)!==year)continue;
     const baseline=Number.parseFloat(p['s2:processing_baseline'])||
       Number(id.match(/_N(\d{4})_/)?.[1])/100 || 0;
     const cloud=Number(p['eo:cloud_cover']??100),sensor=(p.platform||id.slice(0,3))
       .replace(/^sentinel-?2([abc])$/i,(_,v)=>'Sentinel-2'+v.toUpperCase());
     const record={id,date,cloud,sensor,baseline,datetime:p.datetime,year};
     const old=daily.get(date);
     if(!old||old.baseline<baseline||old.baseline===baseline&&cloud<old.cloud)daily.set(date,record);
   }
   const rows=[...daily.values()].sort((a,b)=>b.date.localeCompare(a.date));
   if(rows.length)yearCache.set(year,rows);
   return rows.slice();
 };

 function decode(buf,w,h){
   const dv=new DataView(buf);
   if(buf.byteLength<12||dv.getUint8(0)!==147)throw Error('Sentinel-2 資料格式異常');
   const prefix=dv.getUint8(6)===1?10:12;
   const len=prefix===10?dv.getUint16(8,true):dv.getUint32(8,true);
   const info=new TextDecoder().decode(new Uint8Array(buf,prefix,len));
   const dims=info.match(/shape['"]:\s*\(([^)]+)\)/)?.[1].split(',').map(Number);
   const type=info.match(/descr['"]:\s*['"]([^'"]+)/)?.[1];
   const Typed={'<u2':Uint16Array,'<i2':Int16Array,'<u4':Uint32Array,'<i4':Int32Array,'<f4':Float32Array,'<f8':Float64Array}[type];
   if(!Typed||!dims||dims[0]<6||dims[1]!==h||dims[2]!==w||info.includes('True'))
     throw Error('Sentinel-2 格網不符 '+info);
   return bands.map((_,i)=>new Typed(buf,prefix+len+i*w*h*Typed.BYTES_PER_ELEMENT,w*h));
 }
 const rad=Math.PI/180,merc=a=>Math.asinh(Math.tan(a*rad)),north=merc(bounds[3]),south=merc(bounds[1]),
       lon=x=>bounds[0]+(bounds[2]-bounds[0])*x/width,
       lat=y=>Math.atan(Math.sinh(north+(south-north)*y/height))/rad;
 async function part(id,x0,y0,w,h,signal){
   const bbox=[lon(x0),lat(y0+h),lon(x0+w),lat(y0)].map(v=>v.toFixed(10));
   const query=new URLSearchParams({collection,item:id,dst_crs:'EPSG:3857',return_mask:'false'});
   for(const key of bands)query.append('assets',key);
   return decode(await get('data/v1/item/bbox/'+bbox.join(',')+'/'+w+'x'+h+'.npy?'+query,signal),w,h);
 }
 // Keep clear vegetation, non-vegetated surfaces and water. Reject unclassified,
 // missing, saturated, shadowed, cloudy, cirrus and snow pixels.
 const tone=x=>Math.round(255*Math.min(1,x/2700)**.70);
 const ratio=(a,b)=>Math.round(254*a/(a+b));
 window.readS2=async (record,signal,onStatus=()=>{})=>{
   if(!record||!record.id||!record.date)throw Error('請選擇 Sentinel-2 取景日期');
   const {id,date,sensor,baseline}=record;
   // Baseline takes priority over acquisition date for reprocessed historic data.
   const offset=(baseline?baseline>=4:date>='2022-01-25')?1000:0;
   const rgb=document.createElement('canvas');rgb.width=width;rgb.height=height;
   const ctx=rgb.getContext('2d'),pixels=new Uint8ClampedArray(width*height*4);
   const queue=[];let valid=0,loaded=0,ended=false;
   for(let y=0;y<height;y+=660)for(let x=0;x<width;x+=769)
     queue.push([x,y,Math.min(width-x,769),660]);
   const count=queue.length;
   const progress=()=>onStatus(date+' Sentinel-2 讀取影像 '+loaded+' / '+count);
   async function process(){
     while(queue.length&&!ended){
       const [x,y,w,h]=queue.shift();
       const [R,G,B,N,S,QA]=await part(id,x,y,w,h,signal);
       if(ended||signal?.aborted)return;
       const img=ctx.createImageData(w,h),c=img.data;
       for(let row=0,i=0;row<h;row++){
         for(let j=(width*(y+row)+x)*4,end=i+w;i<end;i++,j+=4){
           if(QA[i]!==4&&QA[i]!==5&&QA[i]!==6)continue;
           const r=R[i]-offset,g=G[i]-offset,b=B[i]-offset,n=N[i]-offset,s=S[i]-offset;
           if(Math.min(r,g,b,n,s)<0||Math.max(r,g,b,n,s)>10000||!R[i]||!G[i]||!B[i]||!N[i]||!S[i]||r+n===0||n+s===0)continue;
           const t=i*4;c[t]=tone(r);c[t+1]=tone(g);c[t+2]=tone(b);c[t+3]=255;
           pixels[j]=ratio(n,r);pixels[j+1]=ratio(s+r,n+b);pixels[j+2]=ratio(n,s);pixels[j+3]=255;
           valid++;
         }
       }
       ctx.putImageData(img,x,y);loaded++;progress();
     }
   }
   progress();
   try{await Promise.all([process(),process()])}finally{ended=true}
   if(signal?.aborted)throw signal.reason;
   if(!valid)throw Error(date+' 無通過雲影與品質篩選的像元，請換日期。');
   return {year:+date.slice(0,4),date,id,sensor,baseline,cloud:record.cloud,offset,dates:[date],scenes:[id],
     collection,source:'Copernicus Sentinel-2 L2A · Microsoft Planetary Computer',crs:'EPSG:3857',
     width,height,bounds:bounds.slice(),coverage:valid/(width*height),coverage2:0,rgb,pixels,colors:[]};
 };
})();
