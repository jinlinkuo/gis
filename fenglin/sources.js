'use strict';
// Each side has its own acquisition, product type and map source.
let samples={},photoPane,photo,activeLoad,fillPattern,requested=[{},{}];
const srcNames={ls:'Landsat',s2:'Sentinel-2',emap:'臺灣通用電子地圖',photo:'正射影像圖'};
const s2Lists=new Map(),s2Pending=new Map(),recent=new Map();
const sideIds=['start','end'],sides=['A','B'],ref=k=>k==='emap'||k==='photo';
const yMeta=y=>years.find(d=>d.year===+y),abbr=k=>({emap:'通用電子地圖',photo:'正射影像',ls:'Landsat',s2:'Sentinel-2'})[k];
const labelSide=d=>ref(d.kind)?abbr(d.kind):d.date||String(d.year);
const short=d=>ref(d.kind)?abbr(d.kind):d.date?d.date.slice(2).replaceAll('-','/') :d.year+' 年';
const canCompare=()=>A&&B&&A.pixels&&B.pixels&&A.kind===B.kind&&!!A.date===!!B.date&&A.key!==B.key;
function provenance(){
 return {source:[...new Set([A.source,B.source])].join(' / '),source_A:A.sensor,source_B:B.sensor,year_A:A.year||'',year_B:B.year||'',dates_A:A.dates.join('|'),dates_B:B.dates.join('|'),scene_A:A.scenes.join('|'),scene_B:B.scenes.join('|'),label_A:labelSide(A),label_B:labelSide(B),event_date:$('eventDay').value}
}
const getYear=k=>+$(sideIds[k]).value;
function card(k){
 let code=sides[k],side=k?'右側':'左側',id=sideIds[k];
 return `<div class="yearbox"><span><i class="${k?'b':''}">${code}</i> ${side}圖層</span>
 <select id="type${code}" class="sourceSel" aria-label="${side}來源"><option value="ls">Landsat</option><option value="s2">Sentinel-2</option><option value="emap">臺灣通用電子地圖</option><option value="photo">正射影像圖</option></select>
 <select aria-label="${side}年份" class="yr" id="${id}"></select>
 <select aria-label="${side}取景日期" id="day${code}" class="day"></select>
 <small id="sensor${code}"></small><div class="dates" id="dates${code}"></div></div>`
}
function readRequest(k){
 let c=sides[k],kind=$('type'+c).value,year=getYear(k),date=$('day'+c).value||'';
 return {kind,year,date,key:ref(kind)?kind:kind+'-'+year+'-'+date}
}
function sideYear(k,kind,year,date){
 let c=sides[k],ys=$(sideIds[k]),ds=$('day'+c),isMap=ref(kind);
 $('type'+c).value=kind;
 ys.hidden=ds.hidden=isMap;
 ys.replaceChildren();ds.replaceChildren();
 if(isMap)return;
 let range=kind==='ls'?years.map(d=>d.year):Array.from({length:Math.max(years.at(-1).year,new Date().getFullYear())-2017+1},(_,i)=>2017+i);
 for(let y of range)ys.add(new Option(y,y));
 ys.value=range.includes(+year)?year:kind==='ls'?years.at(-1).year:2025;
 if(kind==='ls'){
  let d=yMeta(ys.value);
  ds.add(new Option('年度合成',''));
  d.dates.forEach(v=>ds.add(new Option(v.slice(5).replace('-','/')+' 單景',v)));
  if(d.dates.includes(date))ds.value=date;
  ds.disabled=false
 }else{
  if(date&&!date.startsWith(ys.value+'-'))date='';
  const set=(list,ready)=>{
   ds.replaceChildren();ds.disabled=!ready&&!list.length;
   ds.add(new Option(ready?(list.length?'選擇取景日':'查無可用影像'):'查詢日期…',''));
   for(let r of list)ds.add(new Option(r.date.slice(5).replace('-','/')+' · 雲 '+Math.round(r.cloud)+'%',r.date));
   if(date&&list.some(r=>r.date===date))ds.value=date;
   annotateOptions(ds);
  };
  let y=+ys.value;
  const local=Object.values(samples).filter(o=>o.year===y);
  if(s2Lists.has(y)){set(s2Lists.get(y),true);return}
  let pending=local.slice();if(date&&!pending.some(o=>o.date===date))pending.push({date,cloud:0});
  set(pending,false);
  if(date&&!samples[date])ds.selectedOptions[0].textContent=date.slice(5)+' 查詢中';
  s2Catalog(y).then(list=>{
   if($('type'+c).value!=='s2'||+ys.value!==y)return;
   date=ds.value;set(list,true);
   if(date&&!ds.value){load();tell('該日沒有可用的 Sentinel-2 影像，請另選日期');return}
   if(!date)$('sensor'+c).textContent=list.length?'雲量為整幅估計':'本年查無資料，請換年';
  }).catch(()=>{
   if($('type'+c).value!=='s2'||+ys.value!==y)return;
   date=ds.value;set(local,true);if(date&&!ds.value)load();
   $('sensor'+c).textContent=local.length?'連線失敗，僅列預載日期':'目錄連線失敗，請重試';
   if(!ds.value)ds.options[0].textContent='重新查詢日期';
   if(!local.length)ds.add(new Option('重試','retry'));
  })
 }
}
function s2Catalog(y){
 if(s2Lists.has(y))return Promise.resolve(s2Lists.get(y));
 if(!s2Pending.has(y))s2Pending.set(y,listS2(y).then(rows=>{
 const mapByDate=new Map(rows.map(r=>[r.date,r]));
 for(let r of Object.values(samples))if(r.year===y)mapByDate.set(r.date,r);
 const list=[...mapByDate.values()].sort((a,b)=>b.date.localeCompare(a.date));s2Lists.set(y,list);return list
 }).finally(()=>s2Pending.delete(y)));
 return s2Pending.get(y)
}
function choosePair(a,b){
 [a,b].forEach((d,k)=>sideYear(k,d.kind,d.year,d.date));panel('compare');load()
}
function setupSources(){
 $('selectors').innerHTML=card(0)+card(1);
 sides.forEach((c,k)=>{
  let y=k?'b':'a',kind=query.get('src'+c),date=query.get('date'+c)||'';
  if(!Object.hasOwn(srcNames,kind))kind='ls';
  if(!/^20\d\d-\d\d-\d\d$/.test(date))date='';
  sideYear(k,kind,query.get(y)|| (k?years.at(-1).year:2000),date);
  $('type'+c).onchange=()=>{
    let kind=$('type'+c).value;
    if(kind==='s2')sideYear(k,kind,2025,k?'2025-10-01':'2025-09-21');
    else sideYear(k,kind,getYear(k)||(k?years.at(-1).year:2000),'');
    load()
  };
  $(sideIds[k]).onchange=()=>{sideYear(k,$('type'+c).value,getYear(k),'');load()};
  $('day'+c).onchange=()=>{if($('day'+c).value==='retry')sideYear(k,'s2',getYear(k),'');load()}
 });
 $('eventDay').value=query.get('event')||'';
 $('eventDay').onchange=()=>{showDates();clearZones()};
 $('eventExample').onclick=()=>{$('eventDay').value='2025-09-23';choosePair({kind:'s2',year:2025,date:'2025-09-21'},{kind:'s2',year:2025,date:'2025-10-01'})};
 $('swap').onclick=()=>choosePair(readRequest(1),readRequest(0));
 photoPane=map.createPane('photo');photoPane.style.zIndex=269;photoPane.style.pointerEvents='none';
 photo=L.tileLayer('https://wmts.nlsc.gov.tw/wmts/PHOTO2/default/EPSG:3857/{z}/{y}/{x}',{maxZoom:19,pane:'photo'});
 let photoOK=false;photo.on('tileload',()=>photoOK=true).on('load',()=>{if(!photoOK)tell('正射影像連線失敗，請重新選取圖層')});
 $('basemap').onchange=syncMaps;
 let bg=makeCanvas(10,10),bc=bg.getContext('2d');bc.fillStyle='#344b51';bc.fillRect(0,0,10,10);bc.strokeStyle='#67777b';bc.beginPath();bc.moveTo(0,0);bc.lineTo(10,10);bc.stroke();fillPattern=ctx.createPattern(bg,'repeat')
}
function offsetText(t){
 let event=$('eventDay').value;
 if(!event)return '';
 const diff=Math.round((Date.parse(t)-Date.parse(event))/86400000);
 return diff===0?'當日':(diff<0?'前':'後')+Math.abs(diff)+'天'
}
function annotateOptions(ds){
 for(const opt of ds.options){
  if(!/^20\d\d-\d\d-\d\d$/.test(opt.value))continue;
  if(!opt.dataset.original)opt.dataset.original=opt.textContent;
  const when=offsetText(opt.value);
  opt.textContent=opt.dataset.original+(when&&!opt.selected?' · '+when:'')
 }
}
function showDates(){
 requested.forEach((d,k)=>{
  let c=sides[k],v=$('dates'+c);v.replaceChildren();
  annotateOptions($('day'+c));
  if(ref(d.kind)){v.textContent=d.kind==='photo'?'依圖幅拼接，無統一航拍日。':'現行道路與地名，無衛星取景日。';return}
  let dates=d.date?[d.date]:d.kind==='ls'?yMeta(d.year).dates:[];
  if(!dates.length){v.textContent='選取日期後載入單景';return}
  for(let t of dates){
   let when=offsetText(t);
   let el=document.createElement('button');el.className='tag '+(!when?'':when.startsWith('前')?'prior':'post');
   el.textContent=t.slice(5).replace('-','/')+(when?' '+when:'');el.title='查看 '+t+' 單景';
   el.onclick=()=>{let ds=$('day'+c);if([...ds.options].some(o=>o.value===t)){ds.value=t;load()}};
   v.append(el)
  }
 });
}
function syncMaps(){
 let kinds=requested.map(r=>r.kind),base=kinds.includes('emap'),orth=kinds.includes('photo');
 $('basemap').disabled=base;$('basemap').checked=base||wantBase;
 if(base||wantBase)tile.addTo(map);else tile.remove();
 if(orth)photo.addTo(map);else photo.remove();
 $('baseHint').textContent=base?'已指定通用電子地圖作為比對圖層。切換來源後可關閉底圖。':'調低影像不透明度，即可對照底圖道路與地名。';
 $('alpha').disabled=kinds.every(ref);
 $('credit').textContent=[kinds.includes('ls')?'USGS Landsat':'',kinds.includes('s2')?'Copernicus S2':''].filter(Boolean).join(' · ');
 draw()
}
function clipPhoto(w,h,x){
 if(!photoPane||!map.hasLayer(photo))return;
 const [l,r]=[requested[0].kind==='photo'?0:x,requested[1].kind==='photo'?w:x];
 const p=map.containerPointToLayerPoint([l,0]),q=map.containerPointToLayerPoint([r,h]);
 photoPane.style.clipPath=`polygon(${p.x}px ${p.y}px,${q.x}px ${p.y}px,${q.x}px ${q.y}px,${p.x}px ${q.y}px)`
}
let wantBase=true;
async function embedded(rec){
 let prefix='s'+rec.date.replaceAll('-','');
 const get=async tail=>{let im=new Image();im.src=prefix+tail+'.webp';await im.decode();if(im.width!==rec.width||im.height!==rec.height)throw Error('影像尺寸不符');return im};
 let [rgb,idx]=await Promise.all([get(''),get('-i')]),g=makeCanvas(rec.width,rec.height).getContext('2d');
 g.drawImage(idx,0,0);return {...rec,rgb,pixels:g.getImageData(0,0,rec.width,rec.height).data,colors:[]}
}
async function getFrame(d,signal,report){
 let {year,kind,date,key}=d,base={...d,width:645,height:872,bounds:years[0].bounds,dates:[],scenes:[],sensor:srcNames[kind]};
 if(ref(kind))return {...base,year:null,source:'國土測繪中心 '+srcNames[kind]};
 if(recent.has(key))return recent.get(key);
 let o;
 if(kind==='ls'){
  if(!date)o=await readYear(year);
  else {let meta=yMeta(year),id=meta.scenes[meta.dates.indexOf(date)];
   report('讀取 Landsat '+date);let data=await readLandsatScene(id,date,signal);
   o={...meta,...data,sensor:'Landsat '+Number(id.slice(2,4)),dates:[date],scenes:[id],pixels:data.indices.getContext('2d').getImageData(0,0,meta.width,meta.height).data,colors:[]};delete o.indices
  }
 }else{
  if(!date)return {...base,source:'Sentinel-2',empty:true};
  if(samples[date])o=await embedded(samples[date]).catch(()=>null);
  if(!o){
   const r=(await s2Catalog(year)).find(r=>r.date===date);if(!r)throw Error('這一天沒有影像，請改選其他日期');
   o=await readS2(r,signal,report)
  }
 }
 if(signal.aborted)throw signal.reason;
 let frame={...o,...d,pattern:fillPattern};
 if(date){recent.set(key,frame);while(recent.size>2)recent.delete(recent.keys().next().value)}
 return frame
}
function invalidate(){
 $('run').disabled=!canCompare();
 let hint=!A||!B?'等候圖層載入':A.empty||B.empty?'請先選取取景日。':!A.pixels||!B.pixels?'通用電子地圖與正射影像僅供定位。變化篩選需兩側皆為同類衛星影像。':A.key===B.key?'請選取不同時期。':!canCompare()?'跨衛星或合成與單景僅供目視比對。請選用同一來源、同類型的兩期影像進行計算。':'';
 $('reason').textContent=hint;$('reason').hidden=!hint
}
async function load(){
 let ver=++version;activeLoad?.abort();activeLoad=new AbortController();let signal=activeLoad.signal;
 requested=[readRequest(0),readRequest(1)];let [a,b]=requested;
 clearZones();setAction('pin');A=B=null;invalidate();syncMaps();showDates();
 $('status').textContent='讀取比對圖層…';
 requested.forEach((d,k)=>{
  let c=sides[k],r=ref(d.kind),single=d.date;
  $('sensor'+c).textContent=r?'國土測繪中心':d.kind==='ls'?(single?'Landsat':yMeta(d.year).sensor)+' · 30 m':'單景 · 10 m';
  $(k?'lb':'la').innerHTML=`<b>${safe(labelSide(d))}</b><small>${r?'國土測繪中心':abbr(d.kind)+(single?' 單景':d.kind==='ls'?' 合成':' 待選日')}</small>`
 });
 $('yearNote').textContent=requested.some(d=>d.kind==='s2')?'Sentinel-2 原生 10 m，選單雲量為整景估計。其他日期每景約需下載 61 MB。':requested.some(d=>d.kind==='ls'&&!d.date)?'年度合成使用多個日期。點選月／日可切換單景。':'單景供事件前後比對，地圖與正射影像僅供定位。';
 document.querySelector('.pairline').innerHTML=`<i>A</i> ${safe(short(a))} → <i class="b">B</i> ${safe(short(b))}<button class="textbtn" id="back">更換</button>`;
 $('back').onclick=()=>panel('compare');
 let report=s=>{if(ver===version)$('status').textContent=s};
 let pa=getFrame(a,signal,report),pb=a.key===b.key?pa:getFrame(b,signal,report);
 let frames=await Promise.allSettled([pa,pb]);if(ver!==version)return;
 [A,B]=frames.map((r,i)=>r.status==='fulfilled'?r.value:{...years[0],...requested[i],sensor:srcNames[requested[i].kind],dates:[],scenes:[],empty:true,failed:true});
 let bad=frames.findIndex(r=>r.status==='rejected');
 $('status').textContent='';
 if(bad>=0){
  $('status').textContent=sides[bad]+' 側未載入。'+String(frames[bad].reason?.message||'請改選日期').slice(0,82);
  let retry=document.createElement('button');retry.textContent='重試';retry.onclick=load;$('status').append(retry)
 }
 [A,B].forEach((d,k)=>{
  if(d.date&&d.pixels)$('sensor'+sides[k]).textContent=d.sensor+' · '+(d.kind==='ls'?30:10)+' m';
  if(d.empty)$('sensor'+sides[k]).textContent=d.failed?'讀取失敗':'待選取景日期';
 });
 invalidate();setMode(mode)
}
function details(){
 if(!A||!B)return tell('圖層載入中');
 dialog('來源與實際取景日',[A,B].map((d,k)=>{
  let label=d.kind==='photo'?'各圖幅航拍時間不同。圖資更新年與航拍年可能不同，請參考圖面年分。':d.kind==='emap'?'現行通用電子地圖，供定位與道路對照。':'尚未取得單景資料。';
  let info=!d.pixels?label:`${d.date?'單景':'年度合成，像元使用的取景日可能不同'} · ${d.kind==='s2'?'10 m（短波紅外原生 20 m）':'30 m'}<br>${d.dates.join('、')}<br>全圖有效 ${pct(d.coverage)}${d.date?'':'，有兩次以上觀測 '+pct(d.coverage2)}${d.local?'，鎮內有效 '+pct(d.local):''}。<details><summary>查看取景景號</summary>${d.scenes.map(s=>'<code>'+safe(s)+'</code>').join('<br>')}</details>`;
  return `<h3><i class="${k?'b':''}">${sides[k]}</i>　${safe(d.sensor)}</h3><p>${info}</p>`
 }).join('<hr>')+'<hr><p>有效率包含雲影檢核，無法代表判讀正確率。全圖範圍包含鄰近鄉鎮。缺值不參與變化計算。</p><a href="years.json" target="_blank" rel="noopener">Landsat 歷年影像清冊 ↗</a>')
}

