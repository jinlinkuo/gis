// Per-year area averages use the same fixed geometry, ignoring invalid pixels.
async function showTrend(f){
 const btn=$('trend'),holder=$('series'), runId=holder.dataset.id=crypto.randomUUID();
 btn.disabled=true;let data=[],todo=years.slice(),geom=f.geometry,idx=[];
 if(geom.type==='Point'){
 let [x,y]=xy(geom.coordinates,years[0]);idx.push(4*(Math.floor(y)*years[0].width+Math.floor(x)))
 }else{maskFor([{geometry:geom}],years[0]).forEach((v,i)=>{if(v)idx.push(i*4)})}
 const alive=()=>holder.isConnected&&$('dialog').open&&holder.dataset.id===runId;
 async function worker(){
 while(todo.length&&alive()){
 let d=todo.shift(),arr=[0,0,0],valid=0,err=false;
 try{
 let pix=cache.get(d.year)?.pixels;
 if(!pix){let im=new Image();im.src=d.year+'-i.'+(d.ext||'webp');await im.decode();let g=makeCanvas(d.width,d.height).getContext('2d');g.drawImage(im,0,0);pix=g.getImageData(0,0,d.width,d.height).data}
 for(let i of idx)if(pix[i+3]){valid++;for(let c=0;c<3;c++)arr[c]+=pix[i+c]-127}
 }catch{err=true}
 data.push({year:d.year,dates:d.dates.join('|'),valid,total:idx.length,err,values:arr.map(v=>valid?+(v/127/valid).toFixed(5):null)});
 btn.textContent='讀取年度影像 '+data.length+' / '+years.length
 }}
 await Promise.all([worker(),worker(),worker()]);if(!alive())return;
 data.sort((a,b)=>a.year-b.year);btn.hidden=true;
 const colors=['#0d7055','#ba5d1e','#2878b8'],x=i=>34+371*i/(data.length-1),y=v=>90-74*v;
 let chart='<svg viewBox="0 0 420 193" style="width:100%;display:block" role="img" aria-label="歷年植生、裸土與水分趨勢">';
 for(let v of [-1,-.5,0,.5,1])chart+=`<text x="27" y="${y(v)+4}" text-anchor="end" fill="#4c6057" font-size="11">${v}</text><path d="M34 ${y(v)}H405" stroke="${v?'#dde8e4':'#a1b4ac'}"/>`;
 for(let [i,d] of data.entries()){
 if(i%5===0)chart+=`<text x="${x(i)}" y="182" text-anchor="middle" font-size="11">${d.year}</text>`;
 if(!d.valid)continue;
 d.values.forEach((v,j)=>{
 if(i>0&&data[i-1].valid)chart+=`<path d="M${x(i-1)} ${y(data[i-1].values[j])}L${x(i)} ${y(v)}" stroke="${colors[j]}" stroke-width="1.8"/>`;
 chart+=`<circle cx="${x(i)}" cy="${y(v)}" r="2.6" fill="${colors[j]}"><title>${d.year} ${keys[j]} ${fmt(v)}</title></circle>`
 })}
 holder.innerHTML='<div>'+colors.map((c,i)=>`<b style="color:${c}">● ${keys[i]}</b>`).join('　')+'</div>'+chart+'</svg><p class="hint">Landsat 年度合成，各年依當年有效像元計算，與上表兩期共同有效範圍可能不同。缺值不連線。</p><details><summary>逐年讀值與有效像元</summary><table><tr><th>年</th><th>NDVI</th><th>BSI</th><th>NDMI</th><th>有效數</th></tr>'+data.map(d=>`<tr><td>${d.year}</td>${d.values.map(v=>'<td>'+fmt(v)+'</td>').join('')}<td>${d.err?'讀取失敗':d.valid}</td></tr>`).join('')+'</table></details><button class="textbtn" id="seriesCSV">下載歷年 CSV</button>';
 $('seriesCSV').onclick=()=>download(data.map(d=>({geometry:f.geometry,properties:{id:f.properties.id,lat:f.properties.lat,lng:f.properties.lng,year:d.year,dates:d.dates,valid:d.valid,total:d.total,NDVI:d.values[0],BSI:d.values[1],NDMI:d.values[2],read_error:d.err}})),'csv','歷年指標_'+f.properties.id)
}

