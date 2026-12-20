'use strict';
const $=id=>document.getElementById(id),all=s=>Array.from(document.querySelectorAll(s));
const paths={time:'M12 7v5l4 2M3 4v6h6M3.2 10a9 9 0 1 1 1.5 7',info:'M12 11v6m0-10v.3M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',share:'M9 15 20 4m-8 0h8v8M9 5H4v15h15v-5',compare:'M12 2v20M8 5H3v14h5m8 0h5V5h-5M8 9l-3 3 3 3m8-6 3 3-3 3',scan:'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5m3-2 4-5 4 5 4-5',list:'M9 5h12M9 12h12M9 19h12M3 5h1m-1 7h1m-1 7h1',swap:'M3 8h17l-4-4M21 16H4l4 4',map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',grid:'M12 2 2 8l10 6 10-6zM2 12l10 6 10-6M2 16l10 6 10-6',upload:'M12 16V3m-5 5 5-5 5 5M3 15v6h18v-6',download:'M12 3v13m-5-5 5 5 5-5M3 16v5h18v-5',pin:'M12 22S4 15 4 10a8 8 0 1 1 16 0c0 5-8 12-8 12zM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',box:'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M12 3h.1M3 12h.1M12 21h.1M21 12h.1',plus:'M4 12h16M12 4v16',minus:'M4 12h16',home:'M3 10l9-7 9 7M5 9v12h5v-7h4v7h5V9',gps:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',close:'M5 5l14 14M5 19 19 5',check:'M4 12l5 5L20 6',edit:'M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4'};
const icon=k=>`<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`;
all('[data-i]').forEach(e=>{e.insertAdjacentHTML('afterbegin',icon(e.dataset.i));if(e.textContent)e.title=e.textContent});
const keys=['NDVI','BSI','NDMI','RGB'],labels=['植生指標','裸土指標','植被水分','自然色'];
const palettes=[['#304b67','#a8977a','#eed991','#bdce75','#6ba64f','#348050','#115b44','#003429'],['#103843','#22685d','#88b198','#f2ecbf','#e4ba7e','#cc8441','#944225','#542520'],['#763e29','#c58249','#e2ba6e','#f1edce','#8dcfc3','#4d9fae','#216185','#142f53']];
const query=new URLSearchParams(location.search),num=(k,d,min,max)=>query.has(k)&&Number.isFinite(+query.get(k))?Math.min(max,Math.max(min,+query.get(k))):d;
let mode=Math.trunc(num('m',3,0,3)),split=num('s',50,1,99),A,B,years,villages,map,tile,limits,bounds,canvas,ctx,layerVill,labelsVill,custom,customLayer,tools,zones,saved,rect,corner,action='pin',spots=[],version=0,notifier;
let records=[],storeKey='guangfu-ltser-v1';
try{records=JSON.parse(localStorage.getItem(storeKey)||'[]')}catch{}
const cache=new Map(),pct=n=>(100*n).toFixed(1)+'%',fmt=n=>n==null?'—':(+n).toFixed(3),safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function tell(s){clearTimeout(notifier);$('toast').textContent=s;$('toast').hidden=false;notifier=setTimeout(()=>$('toast').hidden=true,3600)}
function dialog(title,html){$('title').textContent=title;$('content').innerHTML=html;$('dialog').showModal();$('dialog').scrollTop=0}
$('close').onclick=()=>$('dialog').close();
function panel(name){
 all('section').forEach(e=>e.hidden=e.id!==name);all('nav button').forEach(e=>e.classList.toggle('on',e.dataset.panel===name));document.querySelector('.scroll').scrollTop=0;
}
all('nav button').forEach(b=>b.onclick=()=>panel(b.dataset.panel));
function makeCanvas(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
const lut=palettes.map(colors=>Array.from({length:255},(_,v)=>{
 let t=((v/127-1)+.35)/1.25;if(colors!==palettes[0])t=(v/127-1+.55)/1.1;
 t=Math.min(.99999,Math.max(0,t))*(colors.length-1);let i=Math.floor(t),a=parseInt(colors[i].slice(1),16),b=parseInt(colors[i+1].slice(1),16);
 return [16,8,0].map(k=>(a>>k&255)*(1-t+i)+(b>>k&255)*(t-i))
}));
function raster(d,k){
 if(k===3)return d.rgb;if(d.colors[k])return d.colors[k];
 let c=makeCanvas(d.width,d.height),g=c.getContext('2d'),data=g.createImageData(c.width,c.height),a=d.pixels;
 for(let i=0;i<a.length;i+=4)if(a[i+3]){let col=lut[k][a[i+k]];data.data.set(col,i);data.data[i+3]=255}
 g.putImageData(data,0,0);return d.colors[k]=c
}
async function readYear(year){
 if(cache.has(year))return cache.get(year);
 const meta=years.find(d=>d.year===year);
 async function image(suffix){let im=new Image();im.src=year+suffix+'.'+(meta.ext||'webp');await im.decode();if(im.width!==meta.width||im.height!==meta.height)throw Error('影像格網尺寸不符');return im}
 const [rgb,idx]=await Promise.all([image(''),image('-i')]),g=makeCanvas(idx.width,idx.height).getContext('2d');g.drawImage(idx,0,0);
 const bg=makeCanvas(8,8),bc=bg.getContext('2d');bc.fillStyle='#344b51';bc.fillRect(0,0,8,8);bc.strokeStyle='#67777b';bc.beginPath();bc.moveTo(0,0);bc.lineTo(8,8);bc.stroke();
 const d={...meta,pattern:ctx.createPattern(bg,'repeat'),rgb,pixels:g.getImageData(0,0,idx.width,idx.height).data,colors:[]};
 cache.set(year,d);if(cache.size>5)cache.delete(cache.keys().next().value);return d
}
function setMode(k){
 mode=k;let d=B?.pixels?B:A?.pixels?A:null;
 $('modes').innerHTML='';
 for(let i of [3,0,1,2]){
 let b=document.createElement('button');b.setAttribute('aria-pressed',i===k);b.innerHTML=`<strong>${labels[i]}</strong><small>${keys[i]}</small>${i===k?icon('check'):''}`;b.onclick=()=>setMode(i);
 b.disabled=!d;if(d){let c=makeCanvas(285,150),f=d.width/769,g=c.getContext('2d');g.drawImage(d.rgb,210*f,350*f,270*f,142*f,0,0,c.width,c.height);
 if(i!==3){let out=g.createImageData(c.width,c.height);for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
 let j=(Math.floor((350+142*y/c.height)*f)*d.width+Math.floor((210+270*x/c.width)*f))*4,t=(y*c.width+x)*4;if(!d.pixels[j+3])continue;out.data.set(lut[i][d.pixels[j+i]],t);out.data[t+3]=255}
 g.putImageData(out,0,0)}b.append(c)}$('modes').append(b)
 }
 if(!spots.length&&k<3)$('channel').value=k;
 legend();draw()
}
function legend(){
 let k=mode;
 const sensors=Array.from(new Set([A,B].filter(d=>d?.pixels).map(d=>d.kind==='ls'?'Landsat 30 m':'Sentinel-2 '+(k===1||k===2?'10/20 m':'10 m'))));
 if(!sensors.length){$('legend').innerHTML='<b>地圖與影像定位</b><div class="line">不提供光譜指標</div>';return}
 $('legend').innerHTML=`<b>${labels[k]} · ${keys[k]}</b>${k===3?'':`<div class="gradient" style="background:linear-gradient(90deg,${palettes[k].join(',')})"></div><div class="ticks"><span>低 ${k?'−0.55':'−0.35'}</span><span>${k?'0.55':'0.90'} 高</span></div>`}${sensors.map(v=>'<div class="line">'+v+'</div>').join('')}${$('vill').checked?'<div class="line"><span>┄　村界</span><small><em class="legend-missing"></em>缺值</small></div>':''}${spots.length?'<div class="line"><span><em class="key" style="background:#ef522f"></em>下降</span><span><em class="key" style="background:#28cefd"></em>上升</span>'+keys[+$('channel').value]+'</div>':''}${custom?'<div class="line"><span><em class="key" style="background:#cc93ff"></em>匯入範圍</span></div>':''}`
}
function draw(){
 if(!ctx)return;
 let {x:w,y:h}=map.getSize(),dpr=Math.min(devicePixelRatio,2);
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);canvas.style.width=w+'px';canvas.style.height=h+'px'}
 L.DomUtil.setPosition(canvas,map.containerPointToLayerPoint([0,0]));ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 clipPhoto(w,h,w*split/100);if(!A)return;
 let p=map.latLngToContainerPoint(bounds.getNorthWest()),q=map.latLngToContainerPoint(bounds.getSouthEast()),x=w*split/100;
 ctx.imageSmoothingEnabled=map.getZoom()<13.6;ctx.globalAlpha=+$('alpha').value/100;
 for(let [s,start,end] of [[A,0,x],[B,x,w]]){
 if(ref(s.kind))continue;ctx.save();ctx.beginPath();ctx.rect(start,0,end-start,h);ctx.clip();
 if(!s.pixels){ctx.globalAlpha=1;ctx.fillStyle=fillPattern;ctx.fillRect(start,0,end-start,h);ctx.restore();continue}
 ctx.imageSmoothingEnabled=map.getZoom()<(s.kind==='s2'?15.1:13.6);
 if(s.kind==='s2'&&mode!==3&&!s.colors[mode])s.colors=[];
 if(ctx.globalAlpha>0){ctx.drawImage(raster(s,mode),p.x,p.y,q.x-p.x,q.y-p.y);if(ctx.globalAlpha===1){ctx.globalCompositeOperation="destination-over";ctx.fillStyle=s.pattern;ctx.fillRect(p.x,p.y,q.x-p.x,q.y-p.y)}}ctx.restore()
 }
}
function slide(n){split=Math.min(99,Math.max(1,n));$('stage').style.setProperty('--at',split+'%');$('divider').setAttribute('aria-valuenow',Math.round(split));draw()}
const line=$('divider');
line.onpointerdown=e=>{line.setPointerCapture(e.pointerId);e.preventDefault()};
line.onpointermove=e=>{if(line.hasPointerCapture(e.pointerId)){let r=$('map').getBoundingClientRect();slide(100*(e.clientX-r.left)/r.width)}};
line.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){slide(split+(e.key==='ArrowRight'?2:-2));e.preventDefault()}};
line.ondblclick=()=>slide(50);
function showVill(){
 if($('vill').checked){layerVill.addTo(map);labelsVill.addTo(map)}else{layerVill.remove();labelsVill.remove()}legend()
}
function focusTown(){map.fitBounds(limits,{padding:[22,27]})}
function setupMap(){
 let [w,s,e,n]=years[0].bounds;bounds=L.latLngBounds([s,w],[n,e]);
 map=L.map('map',{attributionControl:false,zoomControl:false,zoomSnap:.1,zoomDelta:.5,zoomAnimation:false,preferCanvas:true,minZoom:10,maxZoom:19,maxBounds:[[23.37,121.15],[23.93,121.71]],maxBoundsViscosity:.9});
 tile=L.tileLayer('https://wmts.nlsc.gov.tw/wmts/EMAP/default/EPSG:3857/{z}/{y}/{x}',{maxZoom:19}).addTo(map);
 let tileOK=false;tile.on('tileload',()=>tileOK=true).on('load',()=>{if(!tileOK&&($('basemap').disabled||+$('alpha').value<100))tell('通用電子地圖暫時無法連線')});
 const p=map.createPane('raster');p.style.zIndex=310;p.style.pointerEvents='none';canvas=L.DomUtil.create('canvas','leaflet-layer',p);ctx=canvas.getContext('2d');
 layerVill=L.geoJSON(villages,{interactive:false,style:{color:'#fff',weight:1.5,opacity:.83,dashArray:'5 5',fill:false}});
 limits=layerVill.getBounds();labelsVill=L.layerGroup();for(let f of villages.features){
 let {name,lng,lat}=f.properties;L.marker([lat,lng],{interactive:false,keyboard:false,icon:L.divIcon({className:'vname',html:safe(name),iconSize:[58,22]})}).addTo(labelsVill)
 }
 const adjustLabels=()=>{let points=[];labelsVill.eachLayer(l=>{let el=l.getElement();if(!el)return;let p=map.latLngToContainerPoint(l.getLatLng()),ok=!points.some(q=>Math.abs(p.x-q.x)<48&&Math.abs(p.y-q.y)<18);el.style.display=ok?'':'none';if(ok)points.push(p)})};
 map.on('move zoom resize viewreset',draw).on('zoomend',adjustLabels);
 let size=map.getSize(),z=Math.max(map.getBoundsZoom(bounds,true),map.getBoundsZoom(limits,false,[32,36]));
 map.setView([num('y',23.649,23.4,23.9),num('x',121.434,121.17,121.69)],num('z',Math.min(13.6,z+.08),10,19));
 showVill();adjustLabels();L.control.scale({imperial:false,maxWidth:100}).addTo(map);
 saved=L.featureGroup().addTo(map);zones=L.featureGroup().addTo(map);tools=L.layerGroup().addTo(map);
 $('home').onclick=$('homeText').onclick=focusTown;$('plus').onclick=()=>map.zoomIn();$('minus').onclick=()=>map.zoomOut();
 $('vill').onchange=()=>{showVill();adjustLabels()};
 $('basemap').onchange=()=>{if($('basemap').checked)tile.addTo(map);else tile.remove()};
 $('alpha').oninput=()=>{$('percent').value=$('alpha').value+'%';draw()};
 $('gps').onclick=()=>map.locate({enableHighAccuracy:true,timeout:9000});let gps;
 map.on('locationfound',e=>{if(!bounds.contains(e.latlng))return tell('目前位置在影像範圍外');gps?.remove();gps=L.circleMarker(e.latlng,{radius:7,color:'white',fillColor:'#1682f4',fillOpacity:1}).addTo(map);map.setView(e.latlng,15)}).on('locationerror',()=>tell('無法定位，請確認瀏覽器的位置權限'));
 map.on('click',e=>inspect(e.latlng));map.on('mousemove',e=>{$('coord').textContent=e.latlng.lat.toFixed(5)+'° N　'+e.latlng.lng.toFixed(5)+'° E';if(corner)rect.setBounds([corner,e.latlng])});
 new ResizeObserver(()=>map.invalidateSize()).observe($('stage'));slide(split)
}

