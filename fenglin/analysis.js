/* Delineation on an aligned EPSG:3857 image grid. No map or GIS library needed.
 * A mask cell of 1 accepts the entire corresponding pixel (cell-centre sampling).
 * Four-connected regions keep positive and negative changes separate. */
(function () {
  'use strict';
  window.scan = function scan(a, b, mask, channel, direction, threshold, minHa) {
    const {width:w, height:h, bounds:[west,south,east,north]} = a, size=w*h;
    if (!(w>0 && h>0 && w===b.width && h===b.height &&
          west<east && south<north && north<90 && south> -90 &&
          a.bounds.every((v,i)=>Math.abs(v-b.bounds[i])<1e-9) &&
          a.pixels.length===size*4 && b.pixels.length===size*4 && mask?.length===size))
      throw Error('請確認影像及分析遮罩在相同的網格與範圍內');
    channel=+channel; direction=+direction; threshold=+threshold; minHa=+minHa;
    if(![0,1,2].includes(channel) || ![-1,0,1].includes(direction) ||
       !(threshold>=0 && threshold<=2 && minHa>=0))
      throw Error('請確認指標、方向、變化門檻與面積設定');

    const rad=Math.PI/180, top=Math.asinh(Math.tan(north*rad));
    const dx=(east-west)/w, dy=(top-Math.asinh(Math.tan(south*rad)))/h;
    const lat=y=>Math.atan(Math.sinh(top-y*dy))/rad;
    const xy=(x,y)=>[+(west+x*dx).toFixed(9), +lat(y).toFixed(9)];
    // Exact area between parallels on the WGS84 ellipsoid. Web Mercator
    // map-plane metres, especially away from the equator, overstate ground area.
    const e=Math.sqrt(0.0066943799901413165);
    const zone=y=>{
      const s=Math.sin(lat(y)*rad);
      return (s/(1-e*e*s*s)+Math.atanh(e*s)/e)*0.5;
    };
    const scale=6378137**2*(1-e*e)*dx*rad/1e4;
    const haRow=Float64Array.from({length:h},(_,y)=>(zone(y)-zone(y+1))*scale);
    const sign=new Int8Array(size), visited=new Uint8Array(size);
    const af=a.pixels, bf=b.pixels, limit=threshold*127;
    for(let k=0;k<size;k++) {
      const i=k*4;
      if(!mask[k] || !af[i+3] || !bf[i+3]) continue;
      const d=bf[i+channel]-af[i+channel];
      if(d && Math.abs(d)>=limit-1e-10 && (!direction || d*direction>0))
        sign[k]=Math.sign(d);
    }

    const q=new Uint32Array(size), stride=w+1;
    // Outgoing edge bits: east, south, west, north. Traversal has the
    // occupied cell on the left in geographic coordinates (RFC 7946).
    const edges=new Uint8Array(stride*(h+1)), steps=[1,stride,-1,-stride];
    const features=[];
    for(let seed=0;seed<size;seed++) {
      const s=sign[seed];
      if(!s || visited[seed]) continue;
      let count=1, ha=0, before=0, after=0, cx=0, cy=0;
      q[0]=seed;
      visited[seed]=1;
      for(let j=0;j<count;j++) {
        const k=q[j],x=k%w,y=(k-x)/w,m=haRow[y],i=k*4+channel;
        ha+=m; cx+=m*x; cy+=m*y;
        before+=af[i]-127; after+=bf[i]-127;
        if(x && sign[k-1]===s && !visited[k-1]) {q[count++]=k-1; visited[k-1]=1;}
        if(x<w-1 && sign[k+1]===s && !visited[k+1]) {q[count++]=k+1; visited[k+1]=1;}
        if(y && sign[k-w]===s && !visited[k-w]) {q[count++]=k-w; visited[k-w]=1;}
        if(y<h-1 && sign[k+w]===s && !visited[k+w]) {q[count++]=k+w; visited[k+w]=1;}
      }
      if(ha<minHa) continue;
      cx/=ha; cy/=ha;
      // The centroid can lie in a hole. Use the member cell nearest to it.
      let dist=Infinity, best=seed;
      const vertices=[];
      for(let j=0;j<count;j++){
        const k=q[j],x=k%w,y=(k-x)/w,p=k+y;
        const d=(x-cx)**2+(y-cy)**2;
        if(d<dist){best=k; dist=d;}
        if(!x || sign[k-1]!==s) {edges[p]|=2; vertices.push(p);}
        if(!y || sign[k-w]!==s) {edges[p+1]|=4; vertices.push(p+1);}
        if(x===w-1 || sign[k+1]!==s) {edges[p+stride+1]|=8; vertices.push(p+stride+1);}
        if(y===h-1 || sign[k+w]!==s) {edges[p+stride]|=1; vertices.push(p+stride);}
      }
      const rings=[];
      for(const start of vertices) {
        if(!edges[start]) continue;
        let p=start,dir=31-Math.clz32(edges[p]),area2=0;
        const ring=[];
        do {
          const x=p%stride, y=(p-x)/stride;
          edges[p]&=~(1<<dir);
          p+=steps[dir];
          const u=p%stride,v=(p-u)/stride;
          area2+=x*v-u*y;
          // At diagonal saddles, turn right to keep touching holes distinct.
          const bits=edges[p], right=(dir+1)&3, left=(dir+3)&3;
          const next=bits&(1<<right) ? right : bits&(1<<dir) ? dir : left;
          if(next!==dir || p===start) ring.push(xy(u,v));
          dir=next;
        } while(p!==start);
        ring.push(ring[0]);
        if(area2<0) rings.unshift(ring); else rings.push(ring);
      }
      const [lng,lat0]=xy(best%w+0.5,Math.floor(best/w)+0.5);
      const avg=v=>+(v/(127*count)).toFixed(6);
      features.push({
        type:'Feature',
        geometry:{type:'Polygon',coordinates:rings},
        properties:{ha:+ha.toFixed(6),pixels:count,before:avg(before),after:avg(after),
                    delta:avg(after-before),lng,lat:lat0}
      });
    }
    return features.sort((u,v)=>v.properties.ha-u.properties.ha);
  };
})();
