function info(){
 if(!A)return tell('請稍候，影像載入中');
 dialog('影像資訊', [A,B].map((o,i)=>`<h3><i class="${i?'b':''}">${i?'B':'A'}</i>　${o.year} 年 · ${o.sensor}</h3><p>${o.dates.join('、')}<br>全圖有效 ${pct(o.coverage)}，其中佔全圖 ${pct(o.coverage2)} 的像元有兩次以上有效觀測。</p><details><summary>查看 ${o.dates.length} 筆 USGS 景號</summary>${o.scenes.map(id=>`<code>${safe(id)}</code>`).join('<br>')}</details>`).join('<hr>')+`<hr><p>範圍含鄰近鄉鎮。全圖有效率表示至少一景通過檢查的像元比例，各像元使用日期可能不同。無值處顯示灰色或下方底圖，篩選時會排除。</p><a href="years.json" target="_blank" rel="noopener">所有年度的影像清冊 ↗</a>`)
}
$('meta').onclick=info;
$('historyBtn').onclick=()=>dialog('平地造林政策沿革',`<p>選一組年份回到地圖，看看同一片土地在不同政策階段的地表變化。</p>
<h3>2002 年｜從農田到人工林</h3><p>臺灣加入 WTO 前後，政府因應農業結構調整，鼓勵農地、休耕地及臺糖蔗田造林。鳳林的農業地景也在這段期間改變。</p><button class="outline" data-years="2000,2010">比對 2000 與 2010 年</button>
<h3>2013 年｜停止受理新植</h3><p>原平地造林計畫停止受理新植，已核准案件仍依檢測結果逐年給付，至二十年獎勵期滿。</p><button class="outline" data-years="2012,2021">比對 2012 與 2021 年</button>
<h3>2022 年前後｜早期案件陸續期滿</h3><p>各地塊核准、提前退出與期滿時間不同。林冠變化也可能來自間伐、風災、河道改變、輪作或整地。</p>
<h3>2025 年｜期滿後續輔導</h3><p>符合生物棲地及景觀價值或木材生產價值條件的土地，可按規定申請後續輔導。應以個案臺帳和現勘確認是否持續經營。</p><button class="outline" data-years="2021,2026">比對 2021 與 2026 年</button>
<hr><a href="https://www.fonglin.gov.tw/cp.aspx?n=1866" target="_blank" rel="noopener">鳳林鎮公所 · 地方發展</a>　<a href="https://www.forest.gov.tw/0000061/0000836" target="_blank" rel="noopener">林業保育署 · 作業規範</a>`);
$('content').addEventListener('click',e=>{if(e.target.dataset.years){let [a,b]=e.target.dataset.years.split(',');$('start').value=a;$('end').value=b;$('dialog').close();panel('compare');load()}});
$('methodBtn').onclick=()=>dialog('資料與方法',`<h3>哪些地方值得走一趟？</h3><p>先選兩年，用分隔線比較同一地點。按「變化篩選」可用里界或自行匯入的造林範圍限定區域。點選變化區記錄提問，再從田野清單匯出。</p><p><b>本站沒有核准造林地籍與補助名冊。</b>全鎮掃描包含河川、聚落及一般農地。判定造林、期滿、轉作或光電開發，須另查地籍、臺帳、航照與訪談。</p>
<h3>年度影像如何製作</h3><p>USGS Landsat 5、7、8、9 Collection 2 Level-2 Tier 1 地表反射率，透過 Microsoft Planetary Computer 取得。每年按雙月分組，依雲量排序並跨組選景，保留全幅至少 10% 有效的不同日期，最多五景。排除填充值、膨脹雲、卷雲、雲、雲影、雪、飽和與異常反射率。各波段經比例與偏移校正後，對可用觀測取中位數再計算指標。</p>
<p>每像元約 30 公尺，以 Web Mercator 對齊。自然色經亮度調整與壓縮，指標另存無損圖層，編碼步長約 0.008。雲影殘留、不同季節、感測器差異與混合像元仍可能造成偏差。2026 年採製備當時可取得的資料，實拍日請見影像資訊。</p>
<h3>如何解讀指標</h3><p>NDVI 植生　(NIR − R) / (NIR + R)<br>值高常見於茂密植被，農作物也可能很高。</p><p>BSI 裸土　[(S + R) − (NIR + B)] / [(S + R) + (NIR + B)]<br>值高可能是裸土、河灘或人工鋪面。</p><p>NDMI 植被水分　(NIR − S) / (NIR + S)<br>反映植被含水狀態，不能換算土壤含水量。</p><p>R＝紅光，B＝藍光，NIR＝近紅外，S＝短波紅外一。圖例兩端以外的數值延用端點色。</p>
<h3>變化區如何劃設</h3><p>先依像元中心判斷是否在範圍內。兩期皆有效，且 B − A 符合門檻者，依上下左右四鄰接、同方向合併，再排除過小區塊。面積按 WGS84 橢球估算，代表點取最靠近中心的區內像元。結果為探索性門檻，沒有統計顯著性的意涵。框選統計涵蓋整個矩形，可能跨越鎮界。</p>
<h3>資料來源與隱私</h3><p>內政部國土測繪中心臺灣通用電子地圖、村里界 VILLAGE_NLSC_1150817（2026 年 8 月 17 日，經 plotdb/pdmaptw 簡化，政府資料開放授權條款第1版）。各年均套用同一版界線，僅供定位。</p><p>筆記只存本機瀏覽器，匯入面資料僅本次使用。分享連結包含視圖中心與年份，不含紀錄及匯入圖層。下載的資料請由團隊妥善保存。</p>
<p class="sources"><a href="https://planetarycomputer.microsoft.com/dataset/landsat-c2-l2" target="_blank" rel="noopener">Landsat C2 L2</a>　<a href="https://github.com/plotdb/pdmaptw" target="_blank" rel="noopener">村里界</a>　<a href="https://maps.nlsc.gov.tw/" target="_blank" rel="noopener">國土測繪中心</a>　<a href="years.json" target="_blank" rel="noopener">影像清冊</a>　<a href="update.html" target="_blank" rel="noopener">年度更新工具</a></p>`);
$('share').onclick=async()=>{
 let c=map.getCenter(),u=new URL(location.href);u.search=new URLSearchParams({a:$('start').value,b:$('end').value,m:mode,s:Math.round(split),x:c.lng.toFixed(6),y:c.lat.toFixed(6),z:map.getZoom().toFixed(1),o:$('alpha').value,v:+$('vill').checked,t:+$('basemap').checked});
 try{await navigator.clipboard.writeText(u.href);tell('已複製比對連結，不含田野紀錄或匯入範圍')}catch{dialog('分享視圖','<textarea rows="4" readonly>'+safe(u.href)+'</textarea>')}
};
$('swap').onclick=()=>{let a=$('start').value;$('start').value=$('end').value;$('end').value=a;load()};
async function init(){
 if(!window.L)throw Error('未能連線至地圖元件');
 [years,villages]=await Promise.all(['years.json','villages.geojson'].map(async path=>(await fetch(path)).json()));
 for(let [id,key,def] of [['start','a',2000],['end','b',years.at(-1).year]]){
 let sel=$(id);years.forEach(y=>sel.add(new Option(y.year,y.year)));sel.value=years.some(y=>y.year===+query.get(key))?query.get(key):def;sel.onchange=load
 }
 for(let f of villages.features)$('area').add(new Option(f.properties.name,f.properties.name));
 $('vill').checked=!!num('v',1,0,1);$('basemap').checked=!!num('t',1,0,1);$('alpha').value=num('o',100,0,100);
 setupMap();$('alpha').oninput();$('basemap').onchange();setMode(mode);refresh();await load()
}
init().catch(e=>{$('status').textContent='無法初始化地圖，請確認網路後重新整理。'+e.message});

