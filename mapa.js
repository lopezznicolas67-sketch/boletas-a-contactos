/* Mapa de clientes de El Cerrito, Valle del Cauca.
   Todo pasa en el navegador: el mapa se dibuja con mapa-datos.json y ninguna dirección sale de la página.
   Datos: OpenStreetMap (ODbL), OpenAddresses (CC BY 4.0) y edificios de Microsoft (ODbL) y Google Open Buildings (CC BY 4.0), vía Overture Maps. */
(function(){
'use strict';

/* ---------- ubicar una dirección ---------- */
const VIA={calle:'C',cll:'C',cl:'C',call:'C',c:'C',carrera:'K',crra:'K',cra:'K',cr:'K',kra:'K',kr:'K',k:'K',diagonal:'D',diag:'D',dg:'D',transversal:'T',transv:'T',trans:'T',tv:'T',tr:'T'};
const NUMVIA='(\\d{1,2})\\s*(?:([a-d])(?=$|[^a-z]|s\\b|e\\b|bis))?\\s*(bis\\b)?\\s*(sur\\b|s\\b|este\\b|e\\b|norte\\b|n\\b|oeste\\b|o\\b)?';
const RE_VIA=new RegExp('(?:^|[^a-z])('+Object.keys(VIA).join('|')+')\\s*'+NUMVIA,'g');
const RE_CRUCE=new RegExp('^\\s*(?:con|entre|y|esquina|[,#-])*\\s*(?:('+Object.keys(VIA).join('|')+')\\s*)?#?\\s*'+NUMVIA);
const FUERA=/\b(santa elena|el placer|el castillo|tenerife|amaime|ginebra|palmira|cali|buga|rozo|guacari|costa rica|zabaletas|san antonio|carrizal|vereda|corregimiento|finca|hacienda)\b/;
const clave=(n,l,b,d)=>(+n)+(l||'').toUpperCase()+(b?'b':'')+(d||'').slice(0,1);

function leer(texto){
  let t=String(texto||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/\b(?:numero|nro|num|no|n)\b\s*[.°º]?\s*(?=\d)/g,'#').replace(/\bguion\b/g,'-').replace(/[.°º]/g,' ')
    .replace(/#\s*(\d)(\d\d)(?!\s*-|\d)/g,'#$1-$2').replace(/#\s*(\d\d)(\d\d)(?!\s*-|\d)/g,'#$1-$2').replace(/\s+/g,' ').trim();
  if(!t)return{error:'Sin dirección'};
  if(FUERA.test(t))return{error:'Parece fuera del pueblo'};
  RE_VIA.lastIndex=0;const m=RE_VIA.exec(t);
  if(!m)return{error:'No dice calle ni carrera'};
  const tipo=VIA[m[1]],via=tipo+clave(m[2],m[3],m[4],m[5]),resto=t.slice(RE_VIA.lastIndex);
  const c=RE_CRUCE.exec(resto);
  if(!c)return{error:'Falta el número de la casa',via};
  const cruce=clave(c[2],c[3],c[4],c[5]),p=/^[-,#\s]*(\d{1,3})(?!\d)/.exec(resto.slice(c[0].length));
  const tc=c[1]?VIA[c[1]]:(tipo==='C'||tipo==='D'?'K':'C');
  return{via,cruce,tc,placa:p&&!c[1]?+p[1]:null};
}

function crearUbicador(d){
  const pt=(x,y)=>[d.o[1]+y/1e6,d.o[0]+x/1e6];
  const medio=l=>{let x=0,y=0,n=l.length/3;for(let i=0;i<l.length;i+=3){x+=l[i+1];y+=l[i+2]}return pt(x/n,y/n)};
  function cuadra(via,cruce,placa){
    const l=d.placas[via]&&d.placas[via][cruce];if(!l)return null;
    if(placa===null)return null;
    let mejor=null,dif=1e9;
    for(let i=0;i<l.length;i+=3){
      if(l[i]===placa)return{pos:pt(l[i+1],l[i+2]),exacta:true};
      const e=Math.abs(l[i]-placa)+(l[i]%2===placa%2?0:12);if(e<dif){dif=e;mejor=i}
    }
    return{pos:pt(l[mejor+1],l[mejor+2]),exacta:false};
  }
  function esquina(via,tc,cruce){
    const o=tc+cruce,e=d.esq[[via,o].sort().join('|')];if(e)return{pos:pt(e[0],e[1]),exacta:false};
    const l=(d.placas[via]&&d.placas[via][cruce])||(d.placas[o]&&d.placas[o][via.slice(1)]);
    return l?{pos:medio(l),exacta:false}:null;
  }
  const probar=(a,via,cruce)=>cuadra(via,cruce,a.placa)||esquina(via,a.tc,cruce);
  const cambiar=k=>/[seno]$/.test(k)?[k.slice(0,-1)]:[k+'s',k+'e'];
  return function(texto){
    const a=leer(texto);if(a.error)return a;
    const r=probar(a,a.via,a.cruce);if(r)return r;
    /* a veces falta o sobra «sur» o «este»: solo se acepta si queda una única posibilidad */
    const ops=[...cambiar(a.via).map(v=>[v,a.cruce]),...cambiar(a.cruce).map(c=>[a.via,c])].map(([v,c])=>probar(a,v,c)).filter(Boolean);
    if(ops.length===1)return{pos:ops[0].pos,exacta:false,duda:true};
    return{error:ops.length?'Puede ser norte, sur o este':'No se encontró esa cuadra'};
  };
}

/* ---------- zonas con más clientes ---------- */
const metros=(a,b)=>Math.hypot((a[0]-b[0])*110600,(a[1]-b[1])*110960);
const RADIO=150;
function zonas(puntos,max=5){
  /* cuadrícula de 150 m: cada punto solo se compara con los de las celdas vecinas */
  const n=puntos.length,red=new Map(),cel=p=>[Math.floor(p[0]*110600/RADIO),Math.floor(p[1]*110960/RADIO)],vivo=new Array(n).fill(true),r=[];
  puntos.forEach((p,i)=>{const k=cel(p.pos).join();red.has(k)?red.get(k).push(i):red.set(k,[i])});
  const cerca=c=>{const[a,b]=cel(c),o=[];for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const q of red.get((a+i)+','+(b+j))||[])if(vivo[q]&&metros(c,puntos[q].pos)<=RADIO)o.push(q);return o};
  const vec=puntos.map(p=>cerca(p.pos)),cuenta=vec.map(v=>v.length);
  while(r.length<max){
    let m=-1;for(let i=0;i<n;i++)if(vivo[i]&&(m<0||cuenta[i]>cuenta[m]))m=i;
    if(m<0||cuenta[m]<2)break;
    let c=puntos[m].pos,g=cerca(c);
    const medio=[0,1].map(i=>g.reduce((s,q)=>s+puntos[q].pos[i],0)/g.length),h=cerca(medio);if(h.length>=g.length){c=medio;g=h}
    r.push({centro:c,n:g.length});for(const q of g){vivo[q]=false;for(const w of vec[q])cuenta[w]--}
  }
  return r.sort((a,b)=>b.n-a.n);
}
const NOMBRE={C:'Calle ',K:'Carrera ',D:'Diagonal ',T:'Transversal '},DIR={s:' Sur',e:' Este',n:' Norte',o:' Oeste'};
const nombreVia=k=>{const m=/^(.)(\d+[A-Z]?)(b?)(.?)$/.exec(k);return NOMBRE[m[1]]+m[2]+(m[3]?' Bis':'')+(DIR[m[4]]||'')};
function esquinaCerca(d,pos){
  let b=null,m=1e9;for(const k in d.esq){const e=d.esq[k],x=metros(pos,[d.o[1]+e[1]/1e6,d.o[0]+e[0]/1e6]);if(x<m){m=x;b=k}}
  return b.split('|').map(nombreVia).join(' con ');
}

/* ---------- dibujo del pueblo ---------- */
function capaPueblo(L,d){
  const X=lon=>(lon+180)/360*256,Y=lat=>{const s=Math.sin(lat*Math.PI/180);return(0.5-Math.log((1+s)/(1-s))/(4*Math.PI))*256};
  const fig=a=>{let x=0,y=0;const p=[],b=[1e9,1e9,-1e9,-1e9];for(let i=0;i<a.length;i+=2){x+=a[i];y+=a[i+1];const u=X(d.o[0]+x/1e6),v=Y(d.o[1]+y/1e6);p.push(u,v);b[0]=Math.min(b[0],u);b[1]=Math.min(b[1],v);b[2]=Math.max(b[2],u);b[3]=Math.max(b[3],v)}return{p,b}};
  const vias=d.roads.map(r=>({w:r[0],n:r[1],...fig(r[2])})).sort((a,b)=>a.w-b.w),edif=d.edif.map(fig),areas=d.areas.map(a=>({t:a[0],n:a[1],...fig(a[2])})),agua=d.agua.map(a=>({t:a[0],...fig(a[1])}));
  const sitios=d.sitios.map(s=>({n:s[0],x:X(d.o[0]+s[1]/1e6),y:Y(d.o[1]+s[2]/1e6)})).concat(areas.filter(a=>a.n).map(a=>({n:a.n,x:(a.b[0]+a.b[2])/2,y:(a.b[1]+a.b[3])/2,area:1})));
  const corto=n=>n.replace('Carrera','Cra').replace('Calle','Cl').replace('Diagonal','Dg').replace('Transversal','Tv');
  const med=document.createElement('canvas').getContext('2d'),memo={};
  /* los nombres se acomodan una sola vez por nivel de zoom, para que no se corten entre cuadros */
  function letreros(z){
    if(memo[z])return memo[z];
    const s=2**z,out=[],caja=[];
    const libre=(x,y,w,h)=>{for(const c of caja)if(Math.abs(c[0]-x)<(c[2]+w)/2&&Math.abs(c[1]-y)<(c[3]+h)/2)return false;caja.push([x,y,w,h]);return true};
    if(z>=15)for(const q of sitios){if(q.area&&z<16)continue;med.font='600 12px Archivo,system-ui,sans-serif';const w=med.measureText(q.n).width;if(libre(q.x*s,q.y*s,w+8,18))out.push({t:q.n,x:q.x*s,y:q.y*s,a:0,w,k:1})}
    if(z>=15){
      med.font='600 11px Archivo,system-ui,sans-serif';const ult={};
      for(const v of vias.slice().reverse()){
        if(!v.n||(z<16&&v.w<2))continue;
        const t=corto(v.n),w=med.measureText(t).width,p=v.p;let largo=0;const ac=[0];
        for(let i=2;i<p.length;i+=2){largo+=Math.hypot(p[i]-p[i-2],p[i+1]-p[i-1])*s;ac.push(largo)}
        if(largo<w+6)continue;
        const en=l=>{let i=1;while(i<ac.length-1&&ac[i]<l)i++;const f=(l-ac[i-1])/((ac[i]-ac[i-1])||1);return[(p[2*i-2]+(p[2*i]-p[2*i-2])*f)*s,(p[2*i-1]+(p[2*i+1]-p[2*i-1])*f)*s]};
        const n=Math.max(1,Math.floor(largo/280));
        for(let j=0;j<n;j++){
          const c=largo*(j+.5)/n,a=en(c-w/2),b=en(c+w/2),m=en(c);if(Math.hypot(a[0]-b[0],a[1]-b[1])<w*.96)continue;
          if((ult[t]||[]).some(u=>Math.hypot(u[0]-m[0],u[1]-m[1])<220))continue;
          let g=Math.atan2(b[1]-a[1],b[0]-a[0]);if(g>Math.PI/2)g-=Math.PI;if(g<=-Math.PI/2)g+=Math.PI;
          const W=Math.abs(Math.cos(g))*w+12,H=Math.abs(Math.sin(g))*w+12;
          if(libre(m[0],m[1],W,H)){out.push({t,x:m[0],y:m[1],a:g,w,k:0});(ult[t]=ult[t]||[]).push(m)}
        }
      }
    }
    return memo[z]=out;
  }
  const Capa=L.GridLayer.extend({createTile(co){
    const T=256,R=Math.min(2,window.devicePixelRatio||1),c=document.createElement('canvas');c.width=c.height=T*R;c.style.width=c.style.height=T+'px';
    const g=c.getContext('2d'),s=2**co.z,ox=co.x*T,oy=co.y*T,mg=20/s,v=[co.x*T/s-mg,co.y*T/s-mg,(co.x+1)*T/s+mg,(co.y+1)*T/s+mg];
    const ve=f=>f.b[0]<v[2]&&f.b[2]>v[0]&&f.b[1]<v[3]&&f.b[3]>v[1];
    const ruta=f=>{const p=f.p;for(let i=0;i<p.length;i+=2)g[i?'lineTo':'moveTo'](p[i]*s-ox,p[i+1]*s-oy)};
    g.scale(R,R);g.fillStyle='#f3f3f0';g.fillRect(0,0,T,T);g.lineJoin=g.lineCap='round';
    for(const a of areas)if(ve(a)){g.beginPath();ruta(a);g.fillStyle=a.t?'#ebe5d6':'#d5e8cd';g.fill()}
    for(const a of agua)if(ve(a)){g.beginPath();ruta(a);if(a.t){g.fillStyle='#b5d6ec';g.fill()}else{g.strokeStyle='#b5d6ec';g.lineWidth=Math.max(1.5,(co.z-12)*1.1);g.stroke()}}
    if(co.z>=16){g.beginPath();for(const e of edif)if(ve(e)){ruta(e);g.closePath()}g.fillStyle='#dedfe2';g.fill()}
    const an=[1,3.2,4.4,6].map(w=>w*2**(Math.max(-1.6,(co.z-16)*.75))),vs=vias.filter(ve);
    for(const f of vs)if(f.w){g.beginPath();ruta(f);g.strokeStyle='#c3c6ce';g.lineWidth=an[f.w]+1.6;g.stroke()}
    for(const f of vs){g.beginPath();ruta(f);g.strokeStyle=f.w===3?'#ffe3a3':f.w?'#ffffff':'#dcdcd6';g.lineWidth=an[f.w];g.stroke()}
    g.textAlign='center';g.textBaseline='middle';g.lineWidth=3;g.strokeStyle='rgba(255,255,255,.95)';
    for(const l of letreros(co.z)){const x=l.x-ox,y=l.y-oy;if(x<-l.w||x>T+l.w||y<-l.w||y>T+l.w)continue;
      g.save();g.translate(x,y);g.rotate(l.a);g.font=(l.k?'600 12px':'600 11px')+' Archivo,system-ui,sans-serif';g.strokeText(l.t,0,0);g.fillStyle=l.k?'#3b5a3a':'#4a4f63';g.fillText(l.t,0,0);g.restore()}
    return c;
  }});
  return new Capa({minZoom:13,maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, <a href="https://openaddresses.io" target="_blank" rel="noopener">OpenAddresses</a>, <a href="https://sites.research.google/open-buildings/" target="_blank" rel="noopener">Google Open Buildings</a>, Microsoft vía <a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps</a>'});
}

/* mancha de color: más fuerte donde hay más clientes */
function capaCalor(L,puntos){
  const lat=puntos.map(p=>p.pos[0]),lon=puntos.map(p=>p.pos[1]),m=.0035,B=[[Math.min(...lat)-m,Math.min(...lon)-m],[Math.max(...lat)+m,Math.max(...lon)+m]];
  const alto=(B[1][0]-B[0][0])*110600,ancho=(B[1][1]-B[0][1])*110960,paso=Math.max(8,Math.max(alto,ancho)/700),W=Math.ceil(ancho/paso),H=Math.ceil(alto/paso),a=new Float32Array(W*H),r=Math.ceil(260/paso),sg=95/paso;
  for(const p of puntos){const x=(p.pos[1]-B[0][1])*110960/paso,y=(B[1][0]-p.pos[0])*110600/paso;
    for(let j=Math.max(0,y-r|0);j<Math.min(H,y+r);j++)for(let i=Math.max(0,x-r|0);i<Math.min(W,x+r);i++)a[j*W+i]+=Math.exp(-((i-x)**2+(j-y)**2)/(2*sg*sg))}
  let mx=0;for(const v of a)if(v>mx)mx=v;mx=Math.max(mx,3);
  const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),im=g.createImageData(W,H),P=[[255,214,140],[247,140,80],[224,38,58],[120,10,40]];
  for(let i=0;i<a.length;i++){const t=Math.min(1,a[i]/mx);if(t<.06)continue;const u=t*3,k=Math.min(2,u|0),f=u-k;for(let q=0;q<3;q++)im.data[i*4+q]=P[k][q]+(P[k+1][q]-P[k][q])*f;im.data[i*4+3]=255*Math.min(.78,(t-.06)*2.4)}
  g.putImageData(im,0,0);return L.imageOverlay(c.toDataURL(),B,{interactive:false,className:'calor'});
}

/* ---------- buscador ---------- */
const LARGO={C:'calle',K:'carrera',D:'diagonal',T:'transversal'};
const llano=t=>String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').replace(/(^| )(calle|cll|cl|carrera|crra|cra|cr|kra|kr|diagonal|diag|dg|transversal|transv|tv)(?= ?\d| |$)/g,(m,a,v)=>a+LARGO[VIA[v]]+' ').replace(/(\d)([a-z])/g,'$1 $2').replace(/\s+/g,' ').trim();
function buscar(items,texto){
  const q=llano(texto).replace(/(^| )(numero|nro|no|guion)(?= \d)/g,'').trim();if(!q)return[];
  const pal=q.split(' '),num=/^[\d\s+().-]+$/.test(texto.trim())?texto.replace(/\D/g,'').replace(/^57(?=3\d{9}$)/,''):'';
  /* los números deben coincidir completos, menos el último, que se puede estar escribiendo */
  const cabe=(ws,p,ult)=>ws.some(w=>/^\d/.test(p)&&!ult?w===p:w.startsWith(p));
  const r=[];
  for(const x of items){
    if(num.length>=3&&String(x.phone).includes(num)){r.push([0,x]);continue}
    const n=llano(x.name),ws=(n+' '+llano(x.addr)).split(' ');
    if(pal.every((p,i)=>cabe(ws,p,i===pal.length-1)))r.push([n.startsWith(q)?0:(' '+n).includes(' '+q)?1:2,x]);
  }
  return r.sort((a,b)=>a[0]-b[0]||String(a[1].name).localeCompare(b[1].name)).map(a=>a[1]);
}

/* ---------- pestaña ---------- */
const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let L,ctx,datos,mapa,ubicar,capa,modo='puntos',eligiendo=null,encuadrado=false,todos=false,buscado=null,puntoB=null,conOtros=false,firma='',pincel=null;
let radioP=300,sitios=[null,null],activo=0;

function calcular(){
  const listos=[],faltan=[],extra=[],o=conOtros&&ctx.otros();let sin=0;
  for(const x of ctx.items()){
    if(Array.isArray(x.pos))listos.push({x,pos:x.pos,mano:true});
    else{const r=ubicar(x.addr);if(r.error)faltan.push({x,porque:r.error});else listos.push({x,...r})}
  }
  if(o)for(const x of o.l){const r=Array.isArray(x.pos)?{pos:x.pos,mano:true}:ubicar(x.addr);if(r.error)sin++;else extra.push({x,...r})}
  return{listos,faltan,extra,sin,fuera:o?o.fuera:0};
}
const pie=p=>p.mano?'Ubicado a mano':p.exacta?'Casa encontrada':p.duda?'Aproximado: revisa si la dirección lleva «sur» o «este»':'Aproximado a la cuadra';
const movil=t=>/^3\d{9}$/.test(t||'');
const marcar=x=>movil(x.phone)||!x.tel?'+57'+x.phone:String(x.tel).replace(/[^\d+]/g,'');
const wasap=x=>movil(x.phone)?`<a class="wa" href="https://wa.me/57${x.phone}" target="_blank" rel="noopener">WhatsApp</a>`:'';
function globo(grupo){
  return(grupo.length>1?`<p class="gl-n">${grupo.length} ${grupo.some(p=>p.x.otro)?'contactos':'clientes'} aquí</p>`:'')+grupo.map(p=>`<div class="gl${p.x.id===buscado?' este':''}"><b>${esc(p.x.name||'(sin nombre)')}</b>${p.x.otro?'<span class="ot">Otro contacto</span>':''}${p.x.phone?`<a href="tel:${esc(marcar(p.x))}">${esc(p.x.phone)}</a>`:''}<span>${esc(p.x.addr||'Sin dirección')}</span><small>${pie(p)}</small><div class="fila">${wasap(p.x)}${p.x.otro?'':`<button type="button" data-mover="${esc(p.x.id)}">Corregir sitio</button>`}</div></div>`).join('');
}
function pintar(){
  if(!mapa)return;
  const{listos,faltan,extra,sin,fuera}=calcular(),zs=zonas(listos);
  if(buscado&&![...listos,...extra].some(p=>p.x.id===buscado))buscado=null;
  capa.clearLayers();puntoB=null;
  if(modo==='zonas'){
    /* si el mapa quedó acercado a otro lado, se aleja para que las zonas se vean */
    if(zs.length&&!zs.some(z=>mapa.getBounds().contains(z.centro)))mapa.fitBounds(L.latLngBounds(zs.map(z=>z.centro)).pad(.25),{maxZoom:16,animate:false});
    if(listos.length)capa.addLayer(capaCalor(L,listos));
    zs.forEach((z,i)=>{
      L.circle(z.centro,{renderer:pincel,radius:RADIO,color:'#0d1433',weight:2,fill:false,interactive:false}).addTo(capa);
      L.marker(z.centro,{keyboard:false,icon:L.divIcon({className:'zn',html:String(i+1),iconSize:[32,32]})}).bindPopup(`<b>Zona ${i+1}</b><br>${z.n} clientes a menos de ${RADIO} metros`).addTo(capa);
    });
  }else{
    const g=new Map();for(const p of [...listos,...extra]){const k=p.pos.map(v=>v.toFixed(5)).join();g.has(k)?g.get(k).push(p):g.set(k,[p])}
    for(const v of g.values()){
      const es=v.some(p=>p.x.id===buscado);if(es)v.sort((a,b)=>(b.x.id===buscado)-(a.x.id===buscado));
      const n=v.length,firme=es||v.some(p=>p.exacta||p.mano);
      const col=v.every(p=>p.x.otro)?'#7443b8':'#0f6b5c',m=L.circleMarker(v[0].pos,{radius:es?14:n>1?11:8,renderer:pincel,color:firme?'#fff':col,weight:es?4:firme?2:3,fillColor:es?'#e0263a':firme?col:'#fff',opacity:buscado&&!es?.55:1,fillOpacity:buscado&&!es?.45:1}).bindPopup(()=>globo(v),{maxHeight:260,minWidth:200});
      if(n>1)m.bindTooltip(String(n),{permanent:true,direction:'center',className:'nm'+(firme?'':' ap')+(col==='#0f6b5c'?'':' ot')});
      m.addTo(capa);if(es)puntoB=m;
    }
  }
  if(puntoB)puntoB.bringToFront();
  if(modo==='punto')pintarSitios(listos,extra);
  $('mPunto').hidden=$('mCuenta').hidden=modo!=='punto';$('mLeyB').hidden=!puntoB;$('mLeyO').hidden=!extra.length;
  const total=listos.length+faltan.length;
  $('mRes').textContent=total?`${listos.length} de ${total} clientes en el mapa.`:'Aún no hay clientes. Los que guardes en Boletas aparecen aquí.';
  $('mLey').style.display=modo!=='zonas'&&(listos.length||extra.length)?'':'none';
  $('mapa').classList.toggle('eligiendo',!!eligiendo||modo==='punto');
  $('mOtrosCaja').hidden=!ctx.puedeOtros();$('mOtros').checked=conOtros;
  if(conOtros)$('mOtrosMsg').textContent=`${extra.length===1?'1 contacto más':extra.length+' contactos más'} en el mapa.`+(sin?` ${sin===1?'1 tiene':sin+' tienen'} una dirección que no se encontró.`:'')+(fuera?` ${fuera===1?'1 es':fuera+' son'} de otra ciudad.`:'')+' No cuentan en las zonas.';
  $('mZonas').innerHTML=zs.length?zs.map((z,i)=>`<li><button type="button" data-z="${z.centro}"><i>${i+1}</i><span><b>${esc(esquinaCerca(datos,z.centro))}</b><small>${z.n} clientes a menos de ${RADIO} metros</small></span></button></li>`).join(''):'<li class="empty">Cuando haya varios clientes cerca unos de otros, las zonas salen aquí.</li>';
  $('mFaltaN').textContent=faltan.length?`Por ubicar (${faltan.length})`:'Por ubicar';
  $('mFalta').innerHTML=faltan.length?(todos?faltan:faltan.slice(0,30)).map(f=>`<li><div><b>${esc(f.x.name||'(sin nombre)')}</b><span>${esc(f.x.addr||'Sin dirección')}</span><span class="pq">${esc(f.porque)}</span></div><button type="button" data-mover="${esc(f.x.id)}">Ubicar</button></li>`).join('')+(!todos&&faltan.length>30?`<li><button type="button" data-todos>Ver los ${faltan.length}</button></li>`:''):'<li class="empty">Todos los clientes están en el mapa.</li>';
  firma=huella();
  if(!encuadrado&&listos.length){encuadrado=true;mapa.fitBounds(L.latLngBounds(listos.map(p=>p.pos)).pad(.08),{maxZoom:17,animate:false})}
}
/* lo que se ve en el mapa; si no cambió, no se redibuja y así no se cierra el globo abierto */
const huella=()=>JSON.stringify([ctx.items().map(x=>[x.id,x.name,x.phone,x.addr,x.pos]),conOtros&&ctx.otros()]);

/* ---------- probar un punto de venta ---------- */
const ICONO=(i,n)=>{const w=54+String(n).length*10;return L.divIcon({className:'st s'+'AB'[i],html:`<i>${'AB'[i]}: ${n}</i>`,iconSize:[w,40]})};
function pintarSitios(listos,extra){
  const n=sitios.map(s=>s&&{c:listos.filter(p=>metros(s,p.pos)<=radioP).length,o:extra.filter(p=>metros(s,p.pos)<=radioP).length});
  sitios.forEach((s,i)=>{if(!s)return;
    L.circle(s,{renderer:pincel,radius:radioP,color:['#0b3f8a','#a34700'][i],weight:3,fillOpacity:.1,interactive:false}).addTo(capa).bringToBack();
    L.marker(s,{icon:ICONO(i,n[i].c),draggable:true,keyboard:false,zIndexOffset:500}).on('dragend',e=>{const p=e.target.getLatLng();activo=i;sitios[i]=[p.lat,p.lng];pintar()}).on('click',()=>{activo=i;pintar()}).addTo(capa)});
  $('mPuntoT').textContent=!n[0]&&!n[1]?'Toca en el mapa el sitio donde pondrían el punto de venta.':n[0]&&n[1]?`Toca el mapa para mover el sitio ${'AB'[activo]}, o arrastra las letras.`:'Toca otro sitio del mapa para compararlo.';
  $('mSitios').innerHTML=sitios.map((s,i)=>s||sitios.some(Boolean)?`<button type="button" class="s${'AB'[i]}" data-sitio="${i}" aria-pressed="${activo===i}"><i>${'AB'[i]}</i><span>${s?`<b>${n[i].c} ${n[i].c===1?'cliente':'clientes'}</b>${n[i].o?`<small>y ${n[i].o} ${n[i].o===1?'contacto más':'contactos más'}</small>`:''}<small>Cerca de ${esc(esquinaCerca(datos,s))}</small>`:'<small>Toca el mapa para poner este sitio</small>'}</span></button>`:'').join('');
  const d=n[0]&&n[1]?n[0].c-n[1].c:null;
  $('mGana').textContent=d===null?'':d===0?'Los dos sitios tienen la misma cantidad de clientes cerca.':`El sitio ${d>0?'A':'B'} tiene ${Math.abs(d)} ${Math.abs(d)===1?'cliente':'clientes'} más a menos de ${radioP} metros.`;
  $('mLimpia').hidden=!sitios.some(Boolean);
}
function ponerSitio(ll){sitios[activo]=[ll.lat,ll.lng];const otro=1-activo;if(!sitios[otro])activo=otro;pintar()}

function verModo(v){modo=v;for(const o of document.querySelectorAll('[data-modo]'))o.setAttribute('aria-pressed',o.dataset.modo===v)}
const todosX=()=>ctx.items().concat(conOtros&&ctx.otros()?ctx.otros().l:[]);
function hallados(){
  const t=$('mBuscar').value;if(buscado){buscado=null;mapa.closePopup();pintar()}
  if(!t.trim()){$('mHallados').innerHTML='';return}
  const r=buscar(todosX(),t);
  $('mHallados').innerHTML=r.length?r.slice(0,6).map(x=>`<li><button type="button" data-ver="${esc(x.id)}"><b>${esc(x.name||'(sin nombre)')}</b><span>${x.otro?'Otro contacto · ':''}${x.phone?esc(x.phone)+' · ':''}${esc(x.addr||'Sin dirección')}</span></button></li>`).join('')+(r.length>6?`<li class="empty">Hay ${r.length-6} más. Escribe algo más para encontrarlo.</li>`:''):'<li class="empty">Ningún cliente coincide.</li>';
}
function ver(id){
  const x=todosX().find(i=>i.id===id);if(!x)return;
  soltar();mapa.closePopup();$('mAviso').textContent='';$('mBuscar').value=x.name||x.phone;$('mBuscar').blur();buscado=id;verModo('puntos');pintar();
  if(puntoB){$('mHallados').innerHTML='';mapa.setView(puntoB.getLatLng(),17,{animate:false});puntoB.openPopup()}
  else{buscado=null;pintar();$('mHallados').innerHTML=`<li class="empty"><b>${esc(x.name||'Este cliente')}</b><span>Todavía no está en el mapa: ${esc((ubicar(x.addr).error||'').toLowerCase())}.</span></li>`+(x.otro?'':`<li><button type="button" data-mover="${esc(x.id)}"><b>Ubicar en el mapa</b></button></li>`)}
}
function elegir(id){
  const x=ctx.items().find(i=>i.id===id);if(!x)return;
  soltar();mapa.closePopup();$('mHallados').innerHTML='';
  const r=Array.isArray(x.pos)?{pos:x.pos}:ubicar(x.addr);
  eligiendo={x,pin:null};
  $('mElige').style.display='flex';$('mEligeT').textContent=`Toca en el mapa dónde queda ${x.name||'este cliente'}${x.addr?' ('+x.addr+')':''}.`;
  $('mSi').disabled=true;verModo('puntos');pintar();
  if(r.pos){mapa.setView(r.pos,18);clavar(r.pos)}
  $('mapaCaja').scrollIntoView({behavior:'smooth',block:'start'});
}
function clavar(ll){
  if(!eligiendo)return;
  if(eligiendo.pin)eligiendo.pin.setLatLng(ll);
  else eligiendo.pin=L.marker(ll,{draggable:true,icon:L.divIcon({className:'pin',html:'<svg viewBox="0 0 24 32" width="36" height="48"><path d="M12 0a12 12 0 0 0-12 12c0 8.5 12 20 12 20s12-11.5 12-20A12 12 0 0 0 12 0z" fill="#e0263a" stroke="#fff"/><circle cx="12" cy="12" r="4.5" fill="#fff"/></svg>',iconSize:[36,48],iconAnchor:[18,48]})}).addTo(mapa);
  $('mSi').disabled=false;
}
function soltar(){if(eligiendo&&eligiendo.pin)eligiendo.pin.remove();eligiendo=null;$('mElige').style.display='none';$('mapa').classList.toggle('eligiendo',modo==='punto')}

function iniciar(){
  L=window.L;ubicar=crearUbicador(datos);
  mapa=L.map('mapa',{center:[3.6845,-76.3105],zoom:15,minZoom:13,maxZoom:19,maxBounds:[[3.655,-76.345],[3.72,-76.28]],zoomControl:false,tap:false});
  L.control.zoom({zoomInTitle:'Acercar',zoomOutTitle:'Alejar'}).addTo(mapa);mapa.attributionControl.setPrefix('');
  capaPueblo(L,datos).addTo(mapa);capa=L.layerGroup().addTo(mapa);pincel=L.canvas({padding:.3,tolerance:6});
  mapa.on('click',e=>{if(eligiendo)clavar(e.latlng);else if(modo==='punto')ponerSitio(e.latlng)});
  $('panelMapa').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.mover)elegir(b.dataset.mover);
    else if('todos'in b.dataset){todos=true;pintar()}
    else if(b.dataset.z){mapa.setView(b.dataset.z.split(',').map(Number),17);$('mapaCaja').scrollIntoView({behavior:'smooth',block:'start'})}
    else if(b.dataset.modo){soltar();if(b.dataset.modo==='punto'&&buscado){buscado=null;$('mBuscar').value=''}verModo(b.dataset.modo);mapa.closePopup();pintar()}
    else if(b.dataset.radio){radioP=+b.dataset.radio;for(const o of document.querySelectorAll('[data-radio]'))o.setAttribute('aria-pressed',o===b);pintar()}
    else if(b.dataset.sitio){activo=+b.dataset.sitio;pintar()}
    else if(b.dataset.ver)ver(b.dataset.ver)
  });
  $('mBuscar').addEventListener('input',hallados);
  $('mBuscar').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const b=$('mHallados').querySelector('[data-ver]');if(b)ver(b.dataset.ver)}});
  $('mSi').onclick=()=>{const p=eligiendo&&eligiendo.pin&&eligiendo.pin.getLatLng();if(!p)return;const x=eligiendo.x;soltar();const ok=ctx.guardarPos(x.id,[+p.lat.toFixed(6),+p.lng.toFixed(6)]);$('mAviso').textContent=ok?`Guardado: ${x.name||'cliente'} quedó ubicado en el mapa.`:'';pintar()};
  $('mNo').onclick=soltar;
  $('mLimpia').onclick=()=>{sitios=[null,null];activo=0;pintar()};
  $('mOtros').onchange=()=>{
    const c=$('mOtros');if(!c.checked){conOtros=false;$('mOtrosMsg').textContent='Apagado. Solo se ven los clientes de la página.';mapa.closePopup();pintar();return}
    c.checked=false;c.disabled=true;$('mOtrosMsg').textContent='Buscando en tus contactos…';
    ctx.cargarOtros(()=>{c.disabled=false;conOtros=true;pintar()},t=>{c.disabled=false;$('mOtrosMsg').textContent=t});
  };
}
const traer=(t,a)=>new Promise((ok,mal)=>{const e=document.createElement(t);Object.assign(e,a);e.onload=ok;e.onerror=()=>mal(new Error('no cargó '+(a.src||a.href)));document.head.appendChild(e)});
let carga=null;
window.Mapa={
  leer,crearUbicador,zonas,buscar,
  abrir(c){
    ctx=c;
    if(mapa){mapa.invalidateSize();pintar();return Promise.resolve()}
    if(!carga)carga=Promise.all([traer('link',{rel:'stylesheet',href:'leaflet.css'}),traer('script',{src:'leaflet.js'}),fetch('mapa-datos.json').then(r=>{if(!r.ok)throw new Error('mapa-datos '+r.status);return r.json()}).then(j=>datos=j)]).then(()=>{iniciar();pintar()}).catch(e=>{carga=null;throw e});
    return carga;
  },
  refrescar(){if(mapa&&!eligiendo&&$('panelMapa').offsetParent!==null&&huella()!==firma)pintar()},
  olvidarOtros(){if(conOtros)$('mOtrosMsg').textContent='Conéctate a Google para ver los otros contactos.';conOtros=false;if(mapa)pintar()}
};
})();
