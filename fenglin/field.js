const rad=Math.PI/180,my=y=>Math.asinh(Math.tan(y*rad)),lat=y=>Math.atan(Math.sinh(y))/rad;
function xy([x,y],grid=A){let [w,s,e,n]=grid.bounds;return [(x-w)/(e-w)*grid.width,(my(n)-my(y))/(my(n)-my(s))*grid.height]}
function insideRing(x,y,r){
 let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){
 let [a,b]=r[i],[u,v]=r[j];if((b>y)!==(v>y)&&x<(u-a)*(y-b)/(v-b)+a)c=!c
 }return c
}
function polygons(g){return g.type==='Polygon'?[g.coordinates]:g.coordinates}
function village(x,y){return villages.features.find(f=>polygons(f.geometry).some(p=>insideRing(x,y,p[0])&&!p.slice(1).some(r=>insideRing(x,y,r))))?.properties.name||'鎮界外'}
function maskFor(features,grid=A){
 const w=grid.width,h=grid.height,m=new Uint8Array(w*h);
 for(let f of features)for(let poly of polygons(f.geometry)){
 const rings=poly.map(r=>r.map(coord=>xy(coord,grid)));
 for(let y=0;y<h;y++){
 let cross=[],cy=y+.5;
 for(let ring of rings)for(let i=1;i<ring.length;i++){
 const [x1,y1]=ring[i-1],[x2,y2]=ring[i];if((y1>cy)!==(y2>cy))cross.push(x1+(cy-y1)*(x2-x1)/(y2-y1))
 }
 cross.sort((a,b)=>a-b);for(let i=1;i<cross.length;i+=2){
 let l=Math.max(0,Math.ceil(cross[i-1]-.5)),r=Math.min(w,Math.ceil(cross[i]-.5));if(r>l)m.fill(1,y*w+l,y*w+r)
 }
 }
 }return m
}
function readStats(g){
 if(!canCompare()){
  let result={separate:true,valid:0,total:0};
  for(let [n,d] of [A,B].entries()){
   let c=sides[n],sum=[0,0,0],count=0,total=0;
   function add(j){total++;if(!d.pixels[j+3])return;count++;for(let i=0;i<3;i++)sum[i]+=d.pixels[j+i]-127}
   if(d.pixels){
     if(g.type==='Point'){let [x,y]=xy(g.coordinates,d);if(x>=0&&y>=0&&x<d.width&&y<d.height)add(4*(Math.floor(y)*d.width+Math.floor(x)))}
     else maskFor([{geometry:g}],d).forEach((v,k)=>{if(v)add(k*4)});
   }
   result['valid_'+c]=count;result['total_'+c]=total;
   for(let i=0;i<3;i++){result[keys[i]+'_'+c]=count?+(sum[i]/127/count).toFixed(5):null;result[keys[i]+'_diff']=null}
  }
  return result
 }
 let totals=[0,0,0,0,0,0],valid=0,all=0;
 function add(k){all++;let i=k*4;if(!A.pixels[i+3]||!B.pixels[i+3])return;valid++;for(let j=0;j<3;j++){totals[j]+=A.pixels[i+j]-127;totals[j+3]+=B.pixels[i+j]-127}}
 if(g.type==='Point'){
 let [x,y]=xy(g.coordinates);if(x>=0&&x<A.width&&y>=0&&y<A.height)add(Math.floor(y)*A.width+Math.floor(x))
 }else{
 const mask=maskFor([{geometry:g}]);for(let k=0;k<mask.length;k++)if(mask[k])add(k)
 }
 let result={valid,total:all};
 keys.slice(0,3).forEach((s,i)=>{for(let [name,n] of [['A',totals[i]],['B',totals[i+3]],['diff',totals[i+3]-totals[i]]])result[s+'_'+name]=valid?+(n/(valid*127)).toFixed(5):null});
 return result
}
function setAction(a){
 action=a;corner=null;tools?.clearLayers();$('instructions').hidden=a!=='box';all('[data-action]').forEach(b=>b.classList.toggle('selected',b.dataset.action===a))
}
all('[data-action]').forEach(b=>b.onclick=()=>{setAction(b.dataset.action);if(action==='pin')tell('點選地圖查看兩期指標')});
$('cancel').onclick=()=>setAction('pin');
function inspect(ll){
 if(!A||!bounds.contains(ll))return tell('請在有效影像範圍內選點');
 let g,lng=ll.lng,y=ll.lat,extra={};
 if(action==='box'){
 if(!corner){corner=ll;rect=L.rectangle([ll,ll],{interactive:false,color:'#ffdc64',weight:2}).addTo(tools);return}
 let r=L.latLngBounds(corner,ll),[a,b]=xy([r.getWest(),r.getSouth()]),[c,d]=xy([r.getEast(),r.getNorth()]);
 if(c-a<1||b-d<1)return tell('請框選至少一個像元寬的區域');
 g=L.rectangle(r).toGeoJSON(9).geometry;lng=r.getCenter().lng;y=r.getCenter().lat;
 extra.ha=+(6371008.8**2*rad*(r.getEast()-r.getWest())*(Math.sin(r.getNorth()*rad)-Math.sin(r.getSouth()*rad))/1e4).toFixed(4)
 }else g={type:'Point',coordinates:[lng,y]};
 setAction('pin');edit(createRecord(g,lng,y,extra))
}
function createRecord(geometry,x,y,more={}){
 return {type:'Feature',geometry,properties:{id:crypto.randomUUID(),name:'',village:village(x,y),lng:+x.toFixed(6),lat:+y.toFixed(6),...provenance(),status:'待查證',note:'',...more,...readStats(geometry)}}
}
function edit(f){
 const p=f.properties,old=records.some(o=>o.properties.id===p.id);
 tools.clearLayers();drawFeature(f,tools,'#ffdb55');
 const kind=p.channel?'變化區':f.geometry.type==='Point'?'觀察點':'框選區';
 dialog(p.village+' · '+kind,`<b>${p.lat.toFixed(5)}° N　${p.lng.toFixed(5)}° E</b> <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${p.lat},${p.lng}">導航 ↗</a>
 <p>${p.ha?'約 '+p.ha.toFixed(2)+' 公頃　':''}${p.separate?'各側有效像元　A '+p.valid_A+'/'+p.total_A+'　B '+p.valid_B+'/'+p.total_B:'共同有效 '+p.valid+' / '+p.total+' 像元'}</p>
 <table><tr><th>${kind==='觀察點'?'指標':'區內平均'}</th><th>A ${safe(p.label_A||p.year_A)}</th><th>B ${safe(p.label_B||p.year_B)}</th><th>B − A</th></tr>
 ${keys.slice(0,3).map(k=>`<tr><td>${k}</td><td>${fmt(p[k+'_A'])}</td><td>${fmt(p[k+'_B'])}</td><td>${fmt(p[k+'_diff'])}</td></tr>`).join('')}</table>
 <p>${p.separate?'各側獨立查值，無光譜資料處顯示「—」，不計算差值。':p.valid?'數值可能受季節、雲影或農作週期影響。':'此處沒有兩期共同有效值。'} 里名依代表點判定。</p>
 <button id="trend" class="outline wide">查看 Landsat 歷年指標曲線</button><div id="series"></div><label>查核名稱<input id="recName" type="text" maxlength="64" value="${safe(p.name||p.village+'・'+kind)}"></label>
 <label>查核進度<select id="progress">${['待查證','已現勘','已訪談','需追蹤'].map(v=>`<option ${v===p.status?'selected':''}>${v}</option>`).join('')}</select></label>
 <label>觀察與訪談提問<textarea id="note" maxlength="1500" rows="2" placeholder="例：確認整地時間、目前作物與原造林紀錄。勿填個資。">${safe(p.note)}</textarea></label>
 <div class="row">${old?'<button class="danger" id="remove">移除</button>':''}<button class="primary wide" id="save">${old?'更新紀錄':'加入田野清單'}</button></div>`);
 $('trend').onclick=()=>showTrend(f);
 $('save').onclick=()=>{p.name=$('recName').value.trim()||kind;p.status=$('progress').value;p.note=$('note').value;p.updated=new Date().toISOString();if(!old)records.unshift(f);$('dialog').close();refresh(true);tell('田野清單已更新，共 '+records.length+' 筆')};
 if(old)$('remove').onclick=()=>{if(!confirm('從這部裝置移除這筆田野紀錄？'))return;records=records.filter(o=>o!==f);$('dialog').close();refresh(true)}
}
$('dialog').onclose=()=>{if(!corner)tools?.clearLayers()};
function drawFeature(f,group,color,handler){
 let p=f.properties;
 let obj=L.geoJSON(f,{interactive:!!handler,bubblingMouseEvents:false,style:{color,weight:2,fillOpacity:.22,interactive:!!handler,bubblingMouseEvents:false},pointToLayer:(ft,ll)=>L.circleMarker(ll,{radius:7,color:'#fff',weight:2,fillColor:color,fillOpacity:1,bubblingMouseEvents:false})}).addTo(group);
 if(handler)obj.on('click',e=>{if(action==='box')inspect(e.latlng);else handler()});
 return obj
}
function row(parent,f,label,small,handler){
 let div=document.createElement('div');div.className='entry';div.innerHTML=`<button>${safe(label)}<small>${safe(small)}</small></button><button class="outline" aria-label="編輯與查核">${icon('edit')}</button>`;
 div.firstChild.onclick=()=>{let p=f.properties;if(f.geometry.type==='Point')map.setView([p.lat,p.lng],15);else map.fitBounds(L.geoJSON(f).getBounds(),{padding:[44,45],maxZoom:16});tools.clearLayers();drawFeature(f,tools,'#ffe558');tell('已定位，按清單鉛筆圖示可編輯')};
 div.lastChild.onclick=handler;parent.append(div)
}
function refresh(save=false){
 if(save)try{localStorage.setItem(storeKey,JSON.stringify(records))}catch{alert('裝置無法儲存，請立即匯出清單備份。')}
 $('count').textContent=records.length;$('fieldJson').disabled=$('fieldCsv').disabled=!records.length;saved.clearLayers();$('records').innerHTML=records.length?'':'<p>尚無紀錄。可從「變化篩選」選取區塊，或直接在地圖上標記。</p>';
 for(let f of records){let p=f.properties;drawFeature(f,saved,'#ffca39',()=>edit(f));row($('records'),f,p.name,p.status+' · '+(p.label_A||p.year_A)+' → '+(p.label_B||p.year_B)+' · '+p.village,()=>edit(f))}
}
function download(fs,type,name){
 if(!fs.length)return;
 let rows=fs.map(f=>({...f.properties,geometry_type:f.geometry.type,map_url:'https://www.google.com/maps?q='+f.properties.lat+','+f.properties.lng}));
 const cols=[...new Set(rows.flatMap(r=>Object.keys(r)))];
 const csv=v=>{let s=String(v??'');if(typeof v==='string'&&/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 let str=type==='csv'?'\ufeff'+[cols.join(','),...rows.map(r=>cols.map(k=>csv(r[k])).join(','))].join('\r\n'):JSON.stringify({type:'FeatureCollection',features:fs});
 let el=document.createElement('a');el.href=URL.createObjectURL(new Blob([str],{type:type==='csv'?'text/csv;charset=utf-8':'application/geo+json'}));el.download='鳳林_'+name+'.'+type;
 el.hidden=true;document.body.append(el);el.click();el.remove();tell('已送出 '+fs.length+' 筆 '+(type==='csv'?'CSV':'GeoJSON')+' 下載請求');setTimeout(()=>URL.revokeObjectURL(el.href),30000)
}
for(let [s,t] of [['Json','geojson'],['Csv','csv']]){
 $('zones'+s).onclick=()=>download(spots,t,'待查變化區_'+labelSide(A)+'_'+labelSide(B)+'_'+keys[+$('channel').value]);
 $('field'+s).onclick=()=>download(records,t,'田野清單_'+new Date().toISOString().slice(0,10))
}
function clearZones(){
 spots=[];zones?.clearLayers();tools?.clearLayers();$('hits').innerHTML=$('summary').textContent='';$('exportScan').hidden=true;legend()
}
function screenChanges(){
 if(!canCompare())return;setAction('pin');clearZones();
 let area=$('area').value,mask=maskFor(villages.features.filter(f=>!area||area==='aoi'||f.properties.name===area));
 if(area==='aoi'){let m=maskFor(custom.features);for(let i=0;i<m.length;i++)mask[i]&=m[i]}
 let channel=+$('channel').value,direction=+$('direction').value,threshold=+$('threshold').value,min=+$('min').value;
 let valid=0,total=0;for(let k=0;k<mask.length;k++)if(mask[k]){total++;if(A.pixels[k*4+3]&&B.pixels[k*4+3])valid++}
 spots=scan(A,B,mask,channel,direction,threshold,min);
 let areaName=$('area').selectedOptions[0].textContent;
 $('summary').textContent=`${areaName} · 共同有效 ${valid} / ${total} 像元。找到 ${spots.length} 區，約 ${spots.reduce((s,o)=>s+o.properties.ha,0).toFixed(2)} 公頃。${spots.length?'':'請調整門檻或分析範圍。'}`;
 $('exportScan').hidden=!spots.length;
 for(let [i,f] of spots.entries()){
 let p=f.properties;Object.assign(p,{id:'F'+String(i+1).padStart(3,'0'),...provenance(),village:village(p.lng,p.lat),scope:areaName,channel:keys[channel],threshold,min_ha:min,direction,status:'待查證'});
 let open=()=>{let data=createRecord(f.geometry,p.lng,p.lat,{...p,id:crypto.randomUUID(),candidate:p.id,name:p.village+' '+p.channel+' '+p.id});edit(data)};
 drawFeature(f,zones,p.delta<0?'#ff5c32':'#25d3ff',open);
 row($('hits'),f,p.id+' '+p.village+' · '+p.ha.toFixed(2)+' ha',p.channel+' '+fmt(p.before)+' → '+fmt(p.after)+'  ('+(p.delta>0?'+':'')+fmt(p.delta)+')',open)
 }
 legend();if(spots.length)map.fitBounds(zones.getBounds(),{padding:[28,32],maxZoom:15});$('summary').scrollIntoView({block:'nearest'});tell('找到 '+spots.length+' 個待查區，已在圖上標示')
}
$('run').onclick=screenChanges;$('clearScan').onclick=clearZones;
for(let id of ['channel','direction','threshold','min','area'])$(id).oninput=()=>{
 clearZones();$('thresholdText').value=(+$('threshold').value).toFixed(2);
 if(id==='area'){let val=$('area').value;
 $('scopeNote').textContent=val==='aoi'?'僅分析匯入範圍與鳳林鎮重疊的部分。':'分析涵蓋所選範圍內的各類地表，包括河床與農田。';
 if(val==='aoi')map.fitBounds(customLayer.getBounds());else if(val)map.fitBounds(L.geoJSON(villages.features.find(f=>f.properties.name===val)).getBounds());else focusTown()}
};
$('loadArea').onclick=()=>$('geo').click();
$('geo').onchange=async e=>{
 let file=e.target.files[0];e.target.value='';if(!file)return;
 try{
 if(file.size>8e6)throw Error('資料超過 8 MB，請先裁切至鳳林鎮');
 let raw=JSON.parse(await file.text()),features=(raw.type==='FeatureCollection'?raw.features:[raw]).map(f=>({type:'Feature',properties:{},geometry:f.geometry||f}));
 if(!features.length||features.some(f=>!['Polygon','MultiPolygon'].includes(f.geometry.type)||polygons(f.geometry).some(p=>!p.length||p.some(r=>r.length<4||r.some(([x,y])=>!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>180||Math.abs(y)>90)||r[0][0]!==r.at(-1)[0]||r[0][1]!==r.at(-1)[1]))))throw Error('請選用 WGS84 經緯度的封閉 Polygon 或 MultiPolygon');
 let data={type:'FeatureCollection',features},ly=L.geoJSON(data,{style:{color:'#dfa6ff',fillOpacity:.09,weight:2},interactive:false});
 if(!limits.intersects(ly.getBounds()))throw Error('匯入圖層與鳳林範圍不重疊');
 customLayer?.remove();custom=data;customLayer=ly.addTo(map);
 if(!$('area').querySelector('[value="aoi"]'))$('area').add(new Option('匯入範圍','aoi'));
 $('geoState').innerHTML=features.length+' 筆面資料，僅在本機顯示。 <button class="textbtn" id="unload">移除</button>';
 $('unload').onclick=()=>{customLayer.remove();custom=null;$('area').querySelector('[value="aoi"]').remove();$('geoState').textContent='';$('area').value='';$('area').oninput()};
 $('area').value='aoi';$('area').oninput();panel('detect')
 }catch(err){tell('無法匯入。'+err.message)}
};
