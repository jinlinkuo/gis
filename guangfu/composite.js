/* USGS Landsat Collection 2 Level 2, cropped with Microsoft Planetary Computer.
   No signed URL or account required. Annual composites use five locally usable
   scenes on the same display grid as imagery/build.py. */
(() => {
  'use strict';
  const box=[121.327,23.56,121.553,23.738], w=769,h=660,N=w*h;
  const names=['red','green','blue','nir08','swir16','qa_pixel','qa_radsat'];
  const pc='https://planetarycomputer.microsoft.com/api/',collection='landsat-c2-l2';
  const req=async (url,signal)=>{
    const timeout=AbortSignal.timeout(60000);
    const r=await fetch(url,{signal:signal?AbortSignal.any([timeout,signal]):timeout});
    if(!r.ok)throw Error('PC '+r.status+' '+(await r.text()).slice(0,180));
    return r;
  };
  async function catalog(year,signal){
    const q=new URLSearchParams({collections:collection,bbox:box.join(','),limit:'500',
      datetime:year+'-01-01T00:00:00Z/'+year+'-12-31T23:59:59Z'});
    const {features}=await (await req(pc+'stac/v1/search?'+q,signal)).json();
    const groups=Array.from({length:6},()=>[]);
    for(const {id,properties:p,assets} of features){
      if(!names.every(name=>assets[name]) || (p['landsat:collection_category']||'T1')!=='T1')continue;
      const date=p.datetime.slice(0,10);
      groups[Math.floor((+date.slice(5,7)-1)/2)].push({
        id,date,cloud:p['eo:cloud_cover']??100,sensor:(p.platform||id.slice(0,4)).replace('landsat-','')});
    }
    const byCloud=(a,b)=>a.cloud-b.cloud||a.id.localeCompare(b.id);
    return groups.flatMap(g=>g.sort(byCloud).map((s,rank)=>({...s,rank})))
      .sort((a,b)=>a.rank-b.rank||byCloud(a,b));
  }
  function npy(buf){
    const b=new DataView(buf);
    if(b.getUint8(0)!==147)throw Error('PC NPY 格式錯誤');
    const v=b.getUint8(6),off=v===1?10:12;
    const head=v===1?b.getUint16(8,true):b.getUint32(8,true);
    const info=new TextDecoder().decode(new Uint8Array(buf,off,head));
    const dims=info.match(/shape['"]:\s*\(([^)]+)\)/)?.[1].split(',').map(Number);
    const type=info.match(/descr['"]:\s*['"]([^'"]+)/)?.[1];
    if(!dims || dims[0]<names.length || dims[1]!==h || dims[2]!==w || type!=='<u2' ||
       info.includes('True'))throw Error('PC NPY '+info);
    return names.map((x,i)=>new Uint16Array(buf,off+head+2*i*N,N));
  }
  async function tif(buf){
    const source=await GeoTIFF.fromArrayBuffer(buf);
    const img=await source.getImage();
    if(img.getWidth()!==w || img.getHeight()!==h || img.getSamplesPerPixel()<7)throw Error('PC TIFF 尺寸或波段數不符');
    return img.readRasters({samples:names.map((_,i)=>i)});
  }
  let fmt='npy';
  async function read(scene,signal){
    const p=new URLSearchParams({collection,item:scene.id,dst_crs:'EPSG:3857',return_mask:'false'});
    names.forEach(b=>p.append('assets',b));
    const base=pc+'data/v1/item/bbox/'+box.join(',')+'/'+w+'x'+h+'.';
    const formats=window.GeoTIFF?[fmt,fmt==='npy'?'tif':'npy']:['npy'];
    let issue='';
    for(const extension of formats){
      try{
        const buf=await (await req(base+extension+'?'+p,signal)).arrayBuffer();
        const bands=extension==='npy'?npy(buf):await tif(buf);
        const [r,g,b,n,s,qa,sat]=bands;
        let good=0;
        for(let i=0;i<N;i++){
          if((qa[i]&63) || sat[i] || Math.min(r[i],g[i],b[i],n[i],s[i])<7273 ||
            Math.max(r[i],g[i],b[i],n[i],s[i])>43636){ r[i]=0; continue }
          good++;
        }
        fmt=extension;
        return good/N>=.1?bands.slice(0,5):null;
      }catch(e){
        if(signal?.aborted)throw e;
        issue+=extension+' '+e.message+' ';
      }
    }
    throw Error(issue);
  }
  const sr=v=>v*.0000275-.2;
  const tone=x=>Math.round(255*Math.min(1,Math.max(0,x/.27))**.70);
  const ratio=(a,b)=>Math.round(127*(1+(a-b)/(a+b)));
  const canvas=()=>{
    const c=document.createElement('canvas');c.width=w;c.height=h;return c;
  };
  function render(samples){
    const rgb=canvas(),indices=canvas(),a=rgb.getContext('2d'),b=indices.getContext('2d');
    const pixels=a.createImageData(w,h),metrics=b.createImageData(w,h);
    const C=pixels.data,I=metrics.data;
    let once=0,twice=0;
    const dn=new Float64Array(5),valid=[],sorted=new Uint16Array(samples.length);
    for(let i=0,j=0;i<N;i++,j+=4){
      valid.length=0;
      for(const s of samples)if(s[0][i])valid.push(s);
      if(!valid.length)continue;
      once++; if(valid.length>1)twice++;
      for(let k=0;k<5;k++){
        const u=valid[0][k][i],v=valid[1]?.[k][i],z=valid[2]?.[k][i];
        if(valid.length<=3)dn[k]=sr(valid.length===1?u:valid.length===2?(u+v)/2:u+v+z-Math.min(u,v,z)-Math.max(u,v,z));
        else{
          for(let t=0;t<valid.length;t++){
            const x=valid[t][k][i];
            let p=t;
            while(p>0 && sorted[p-1]>x){sorted[p]=sorted[p-1];p--}
            sorted[p]=x;
          }
          dn[k]=sr((sorted[(valid.length-1)>>1]+sorted[valid.length>>1])/2);
        }
      }
      C[j]=tone(dn[0]); C[j+1]=tone(dn[1]); C[j+2]=tone(dn[2]); C[j+3]=255;
      I[j]=ratio(dn[3],dn[0]); I[j+1]=ratio(dn[4]+dn[0],dn[3]+dn[2]); I[j+2]=ratio(dn[3],dn[4]); I[j+3]=255;
    }
    a.putImageData(pixels,0,0); b.putImageData(metrics,0,0);
    return {rgb,indices,coverage:once/N,coverage2:twice/N};
  }
  window.readLandsatScene=async(id,date,signal)=>{
    const bands=await read({id,date},signal);
    if(!bands)throw Error(date+' 有效範圍太小，請改選日期。');
    return render([bands]);
  };
  window.composite=async (year,onProgress=()=>{},signal,limit=3)=>{
    year=Number(year);
    if(!Number.isInteger(year)||year<1984||year>2100)throw Error('年份錯誤');
    if(!Number.isInteger(limit)||limit<1||limit>8)throw Error('每年應設定 1 至 8 景');
    onProgress(year+' 查詢 Landsat 典藏');
    const scenes=await catalog(year,signal),used=[],rasters=[];
    let issue,errors=0;
    for(const s of scenes.slice(0,Math.max(18,4*limit))){
      if(used.some(x=>x.date===s.date))continue;
      onProgress(year+' 處理 '+s.date+'，已有 '+used.length+' 景');
      try{
        const data=await read(s,signal);
        if(!data)continue;
        used.push(s);rasters.push(data);
        if(used.length===limit)break;
      }catch(e){
        if(signal?.aborted)throw e;
        issue=e;
        if(++errors>=3)break;
      }
    }
    if(!used.length)throw issue||Error(year+' 無可用影像，共 '+scenes.length+' 景');
    // Guangfu straddles two scene footprints. Keep the same acquisition
    // dates and check the neighbouring row if there is little repeat coverage.
    let compositeData=render(rasters);
    if(compositeData.coverage<.90||compositeData.coverage2<.6){
      const count=bands=>bands[0].reduce((n,x)=>n+(x>0),0);
      for(let j=0;j<used.length;j++){
        const selected=used[j];
        if(!selected.id.includes('_117043_'))continue;
        const other=scenes.find(s=>s.date===selected.date&&s.sensor===selected.sensor&&s.id.includes('_117044_'));
        if(!other)continue;
        onProgress(year+' 檢查同日相鄰景幅 '+other.date);
        try{
          const extra=await read(other,signal);
          if(extra&&count(extra)>count(rasters[j])){
            used[j]=other;
            rasters[j]=extra;
          }
        }catch(e){if(signal?.aborted)throw e}
      }
      compositeData=render(rasters);
    }
    used.sort((a,b)=>a.date.localeCompare(b.date));
    const sensors=[...new Set(used.map(s=>s.sensor))].sort();
    return {year,sensor:'Landsat '+sensors.join(' / '),dates:used.map(s=>s.date),bounds:box.slice(),
      width:w,height:h,scenes:used.map(s=>s.id),collection,crs:'EPSG:3857',
      source:'USGS Landsat C2 L2 地表反射率・Microsoft Planetary Computer',...compositeData};
  };
})();
