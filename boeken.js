"use strict";
/* Boeken: epub inlezen, voorlezen met Google Cloud en synchroniseren via het script in sync/Code.gs.
   Gebruikt de hulpfuncties uit index.html ($, h, store, toast, screen, go, sync, syncCall ...). */
const STEMMEN=[{id:"nl-BE-Wavenet-C",naam:"Vrouw (België)"},{id:"nl-BE-Wavenet-D",naam:"Man (België)"}];
const LIMIET=3500000;            // tekens per maand; Google rekent pas aan boven 4 miljoen
const TEKENS_PER_MIN=850;        // schatting voor de resterende tijd
const VOORUIT=6;                 // zoveel stukken van ongeveer 3 minuten vooraf laden
const SNELHEDEN=[.8,.9,1,1.1,1.25,1.5];

/* ---------- Opslag op het toestel (IndexedDB) ---------- */
let dbP;
const db=()=>dbP=dbP||new Promise((ok,nok)=>{const r=indexedDB.open("boeken",1);r.onupgradeneeded=()=>{r.result.createObjectStore("boek",{keyPath:"id"});r.result.createObjectStore("audio")};r.onsuccess=()=>ok(r.result);r.onerror=()=>nok(r.error)});
async function idb(naam,wijze,f){const t=(await db()).transaction(naam,wijze),r=f(t.objectStore(naam));return new Promise((ok,nok)=>{t.oncomplete=()=>ok(r&&r.result);t.onerror=t.onabort=()=>nok(t.error&&t.error.name==="QuotaExceededError"?new Error("Er is te weinig opslagruimte op dit toestel."):t.error||new Error("Bewaren mislukt."))})}
const boekLees=id=>idb("boek","readonly",s=>s.get(id)),boekBewaar=b=>idb("boek","readwrite",s=>s.put(b)),boekenHier=()=>idb("boek","readonly",s=>s.getAll());
const audioLees=k=>idb("audio","readonly",s=>s.get(k)),audioBewaar=(k,v)=>idb("audio","readwrite",s=>s.put(v,k));
const audioWeg=(id,houd)=>idb("audio","readwrite",s=>{const r=s.getAllKeys();r.onsuccess=()=>r.result.forEach(k=>{const m=/\|d(\d+)\|/.exec(k);if(k.startsWith(id+"|")&&!(houd&&m&&houd(+m[1])))s.delete(k)});return null});

/* ---------- Epub lezen ---------- */
async function unzip(buf){
  const d=new DataView(buf),u=new Uint8Array(buf),dec=new TextDecoder(),uit=new Map();let e=buf.byteLength-22;
  while(e>=0&&d.getUint32(e,true)!==0x06054b50)e--;
  if(e<0)throw new Error("Dit is geen geldig epub-bestand.");
  let p=d.getUint32(e+16,true);
  for(let i=d.getUint16(e+10,true);i>0;i--){
    if(d.getUint32(p,true)!==0x02014b50)break;
    const wijze=d.getUint16(p+10,true),len=d.getUint32(p+20,true),n=d.getUint16(p+28,true),off=d.getUint32(p+42,true);
    const naam=dec.decode(u.subarray(p+46,p+46+n)),s=off+30+d.getUint16(off+26,true)+d.getUint16(off+28,true),ruw=u.subarray(s,s+len);
    uit.set(naam,async()=>{
      if(wijze===0)return ruw;
      if(wijze!==8)throw new Error("Dit epub-bestand gebruikt een onbekende compressie.");
      return new Uint8Array(await new Response(new Blob([ruw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    });
    p+=46+n+d.getUint16(p+30,true)+d.getUint16(p+32,true);
  }
  return uit;
}
const pad=(basis,rel)=>decodeURIComponent(new URL(rel.split("#")[0],"http://x/"+basis).pathname.slice(1));
const tags=(el,naam)=>[...el.getElementsByTagNameNS("*",naam)];
const BLOK=/^(p|div|h[1-6]|li|blockquote|section|article|td|tr|dd|dt|pre|figcaption|header|aside|body)$/i;
function alineas(body){
  const uit=[];let nu="";
  const klaar=()=>{const t=nu.replace(/\s+/g," ").trim();if(/[\p{L}\p{N}]/u.test(t))uit.push(t);nu=""};
  (function loop(n){for(const k of n.childNodes){
    if(k.nodeType===3)nu+=k.data;
    else if(k.nodeType===1&&!/^(script|style|head|svg|nav|rt)$/i.test(k.localName)){
      if(/^(br|hr)$/i.test(k.localName))nu+=" ";
      else if(BLOK.test(k.localName)){klaar();loop(k);klaar()}else loop(k);
    }
  }})(body);klaar();return uit;
}
const knipper="Segmenter"in Intl?new Intl.Segmenter("nl",{granularity:"sentence"}):null;
const AFK=/(?:^|\s)(?:dhr|mevr|mr|dr|prof|ir|ing|drs|st|nr|blz|p|ca|bv|bijv|enz|m\.a\.w|o\.a|d\.w\.z|[A-Z])\.$/i;
function zinnen(al){
  const ruw=knipper?[...knipper.segment(al)].map(x=>x.segment):al.match(/[^.!?…]+[.!?…]*["'”’)]*\s*/g)||[al],uit=[];
  for(const r of ruw){
    const t=r.trim();if(!t)continue;const v=uit[uit.length-1];
    if(v&&(AFK.test(v)||!/[\p{L}\p{N}]/u.test(t)||/^\p{Ll}/u.test(t)&&/["'”’)]$/.test(v)))uit[uit.length-1]=v+" "+t;else uit.push(t);
  }
  return uit.flatMap(z=>z.length<=1500?[z]:z.match(/.{1,1500}(?:\s|$)|.{1,1500}/gs).map(x=>x.trim()).filter(Boolean));
}
// Omslag, colofon en pagina's met een watermerk of persoonlijke gegevens worden nooit voorgelezen of naar Google gestuurd
const OVERSLAAN=/cover|omslag|title-?page|titelpagina|halftitle|copyright|colofon|watermark|watermerk|persoonlijk|personal|inhoudsopgave|inhoud$|(^|\/)(toc|nav)\b/i;
async function leesEpub(buf){
  const zip=await unzip(buf),dec=new TextDecoder();
  const tekst=async n=>{const f=zip.get(n);if(!f)throw new Error("Dit epub-bestand is onvolledig.");return dec.decode(await f())};
  const xml=(t,soort)=>new DOMParser().parseFromString(t,soort||"application/xml");
  if(zip.has("META-INF/encryption.xml")&&/EncryptedData/.test(await tekst("META-INF/encryption.xml"))&&(zip.has("META-INF/rights.xml")||zip.has("META-INF/license.lcpl")))throw new Error("Dit boek heeft een kopieerbeveiliging en kan niet voorgelezen worden.");
  const wortel=tags(xml(await tekst("META-INF/container.xml")),"rootfile")[0];if(!wortel)throw new Error("Dit is geen geldig epub-bestand.");
  const opfPad=wortel.getAttribute("full-path"),opf=xml(await tekst(opfPad)),items=new Map(tags(opf,"item").map(i=>[i.getAttribute("id"),i]));
  const eerste=n=>{const e=tags(opf,n)[0];return e?e.textContent.trim():""};
  const titels=new Map();let deel="";
  const ncx=[...items.values()].find(i=>i.getAttribute("media-type")==="application/x-dtbncx+xml"),nav=[...items.values()].find(i=>/\bnav\b/.test(i.getAttribute("properties")||""));
  const zet=(p,t,o)=>{if(t&&!titels.has(p))titels.set(p,{t,o})};
  if(ncx){const b=pad(opfPad,ncx.getAttribute("href"));for(const n of tags(xml(await tekst(b)),"navPoint")){
    const c=tags(n,"content")[0],l=tags(n,"text")[0],o=n.parentNode.localName==="navPoint"?tags(n.parentNode,"text")[0].textContent.trim():"";if(c&&l)zet(pad(b,c.getAttribute("src")),l.textContent.trim(),o)}}
  else if(nav){const b=pad(opfPad,nav.getAttribute("href"));for(const a of xml(await tekst(b),"text/html").querySelectorAll("nav a[href]"))zet(pad(b,a.getAttribute("href")),a.textContent.trim(),"")}
  const hs=[];
  for(const r of tags(opf,"itemref")){
    const it=items.get(r.getAttribute("idref"));if(!it||r.getAttribute("linear")==="no")continue;
    const n=pad(opfPad,it.getAttribute("href")),info=titels.get(n);
    if(OVERSLAAN.test(n)||OVERSLAAN.test(it.getAttribute("id"))||info&&OVERSLAAN.test(info.t))continue;
    const doc=xml(await tekst(n),"text/html"),al=alineas(doc.body);if(!al.length)continue;
    const z=[];al.forEach(a=>{const s=zinnen(a);s.forEach((t,i)=>z.push(i===s.length-1?{t,e:1}:{t}))});
    if(info||!titels.size||!hs.length)hs.push({t:info?(/^\d+$/.test(info.t)?"Hoofdstuk "+info.t:info.t):titels.size?"Begin":"Deel "+(hs.length+1),d:info?info.o:"",z});
    else hs[hs.length-1].z.push(...z);
  }
  if(!hs.length)throw new Error("In dit boek staat geen tekst om voor te lezen.");
  let cov=tags(opf,"meta").find(m=>m.getAttribute("name")==="cover");cov=cov&&items.get(cov.getAttribute("content"))||[...items.values()].find(i=>/cover-image/.test(i.getAttribute("properties")||""));
  let omslag=null;
  if(cov&&/^image\//.test(cov.getAttribute("media-type")||""))try{omslag=await verklein(new Blob([await zip.get(pad(opfPad,cov.getAttribute("href")))()],{type:cov.getAttribute("media-type")}))}catch{}
  const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",buf));
  hs.forEach(x=>x.n=x.z.reduce((s,y)=>s+y.t.length+1,0));
  return{id:[...hash].slice(0,16).map(x=>x.toString(16).padStart(2,"0")).join(""),titel:eerste("title")||"Naamloos boek",auteur:eerste("creator"),omslag,hs,tekens:hs.reduce((s,x)=>s+x.n,0)};
}
async function verklein(blob){
  const b=await createImageBitmap(blob),f=Math.min(1,400/b.width),c=h("canvas",{width:Math.round(b.width*f),height:Math.round(b.height*f)});
  c.getContext("2d").drawImage(b,0,0,c.width,c.height);return c.toDataURL("image/jpeg",.8);
}

/* ---------- Spraak van Google Cloud ---------- */
const maand=()=>new Date().toISOString().slice(0,7);
const eigenVerbruik=()=>{const v=store.get("verbruik",{});return v.m===maand()?v.n:0};
const verbruik=()=>{const a=store.get("verbruikAnder",{});return eigenVerbruik()+(a.m===maand()?a.n:0)};
const stem=()=>STEMMEN.find(s=>s.id===store.get("stem"))||STEMMEN[0];
const xmlVeilig=t=>t.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"");
// Knipt een hoofdstuk in stukken van ongeveer 3 minuten: onder de limiet van 5000 bytes per aanvraag en liefst op het einde van een alinea
function stukken(z){
  const enc=new TextEncoder(),uit=[];let nu=null;
  z.forEach((x,i)=>{
    const s='<mark name="'+i+'"/>'+xmlVeilig(x.t)+(x.e?'<break time="450ms"/>':" "),n=enc.encode(s).length;
    if(!nu||nu.n+n>4800||nu.n>3800&&z[i-1].e)uit.push(nu={n:0,s:"",van:i});
    nu.n+=n;nu.s+=s;nu.tot=i;
  });
  uit.forEach(x=>x.s+='<break time="2s"/>');          // stilte, zodat het volgende stuk naadloos kan starten
  return uit;
}
// Alle stukken van het boek op een rij. Elk stuk is één geluidsbestand.
const delenCache=new WeakMap();
function delen(b){if(!delenCache.has(b))delenCache.set(b,b.hs.flatMap((x,hi)=>stukken(x.z).map(s=>({...s,hi}))));return delenCache.get(b)}
const deelVan=(b,hi,zi)=>delen(b).findLastIndex(x=>x.hi===hi&&x.van<=zi);
async function spreek(ssml,stemId){
  const sleutel=store.get("gkey");if(!sleutel)throw Object.assign(new Error("Stel eerst je Google-sleutel in."),{stem:1});
  const n=ssml.replace(/<mark[^>]*>/g,"").length;
  if(verbruik()+n>LIMIET)throw new Error("Je gratis tekens voor deze maand zijn bijna op. Volgende maand kun je verder.");
  let r;
  for(let i=0;;i++){
    try{r=await fetch("https://texttospeech.googleapis.com/v1beta1/text:synthesize",{method:"POST",referrerPolicy:"strict-origin-when-cross-origin",headers:{"Content-Type":"application/json","X-Goog-Api-Key":sleutel},
      body:JSON.stringify({input:{ssml},voice:{languageCode:"nl-BE",name:stemId},audioConfig:{audioEncoding:"MP3",sampleRateHertz:24000},enableTimePointing:["SSML_MARK"]})})}
    catch{if(i<2){await wait(1500);continue}throw new Error("Geen verbinding met Google. Controleer je internet.")}
    if((r.status===429||r.status>=500)&&i<2){await wait(2000*(i+1));continue}
    break;
  }
  const j=await r.json().catch(()=>({}));
  if(!r.ok){const m=j.error&&j.error.message||"";
    throw Object.assign(new Error(/API key not valid|API_KEY_INVALID/i.test(m)?"Google herkent je sleutel niet.":/referer|referrer/i.test(m)?"Je sleutel laat dit webadres niet toe. Controleer de websitebeperking.":/billing/i.test(m)?"Activeer eerst de facturatie in Google Cloud.":/has not been used|disabled|blocked/i.test(m)?"Zet eerst de Text-to-Speech API aan voor deze sleutel.":"Google gaf een fout ("+r.status+"). "+m.slice(0,140)),{stem:r.status<404})}
  store.set("verbruik",{m:maand(),n:eigenVerbruik()+n});
  const b=atob(j.audioContent),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);
  return{mp3:u,punten:j.timepoints||[]};
}
// Houdt alleen de echte mp3-frames over en meet de duur exact, zodat stukken aan elkaar passen
function mp3(u){
  const BR={1:[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320],2:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160]},SR=[44100,48000,32000];
  const uit=[];let i=0,duur=0;
  if(u[0]===0x49&&u[1]===0x44&&u[2]===0x33)i=10+((u[6]&127)<<21|(u[7]&127)<<14|(u[8]&127)<<7|u[9]&127);
  while(i+4<=u.length){
    if(u[i]!==0xff||(u[i+1]&0xe0)!==0xe0){i++;continue}
    const v=u[i+1]>>3&3,laag=u[i+1]>>1&3,br=u[i+2]>>4,sr=u[i+2]>>2&3;
    if(v===1||laag!==1||br===0||br===15||sr===3){i++;continue}
    const v1=v===3,hz=SR[sr]/(v1?1:v===2?2:4),sam=v1?1152:576,len=Math.floor(sam/8*BR[v1?1:2][br]*1000/hz)+(u[i+2]>>1&1);
    if(i+len>u.length)break;
    const kop=String.fromCharCode(...u.subarray(i+4,i+44));
    if(!/Xing|Info/.test(kop)){uit.push(u.subarray(i,i+len));duur+=sam/hz}
    i+=len;
  }
  return{delen:uit,duur};
}
const bezig=new Map();
function maakAudio(b,d){
  const st=stem().id,k=b.id+"|d"+d+"|"+st;
  if(!bezig.has(k))bezig.set(k,(async()=>{
    const al=await audioLees(k);if(al)return al;
    const{s,van,tot}=delen(b)[d],t=new Array(tot-van+1).fill(-1);
    const r=await spreek("<speak>"+s+"</speak>",st),m=mp3(r.mp3);if(!m.duur)throw new Error("Google stuurde geen bruikbaar geluid terug.");
    r.punten.forEach(p=>{const i=+p.markName-van;if(i>0&&i<t.length)t[i]=p.timeSeconds});
    t[0]=0;for(let i=1;i<t.length;i++)if(t[i]<t[i-1])t[i]=t[i-1];
    const a={blob:new Blob(m.delen,{type:"audio/mpeg"}),t,duur:m.duur};await audioBewaar(k,a);return a;
  })().finally(()=>bezig.delete(k)));
  return bezig.get(k);
}

/* ---------- Speler ---------- */
const BA=[new Audio(),new Audio()];
let bk=null,bNu=0,bInfo=[null,null],bWissel=false,bLaadt=false,bSpeelt=false,bBeurt=0,slaap=null,bSyncT=0,bVoorbereid=-1;
const plaatsen=()=>store.get("plaats",{});
const plaats=id=>plaatsen()[id]||{h:0,z:0,tijd:0};
const procent=(b,p)=>{let n=0;for(let i=0;i<p.h&&i<b.hs.length;i++)n+=b.hs[i].n;const x=b.hs[p.h];if(x)n+=x.n*Math.min(1,p.z/x.z.length);return Math.min(100,n/b.tekens*100)};
function zetPlaats(b,hi,zi,klaar){
  const a=plaatsen();a[b.id]={h:hi,z:zi,tijd:Date.now(),naam:ikBen().naam,pct:klaar?100:Math.floor(procent(b,{h:hi,z:zi})*10)/10};
  store.set("plaats",a);const v=store.get("plaatsVuil",{});v[b.id]=1;store.set("plaatsVuil",v);
  if(Date.now()-bSyncT>60000){bSyncT=Date.now();boekSync().catch(()=>{})}
}
function zinOp(i){const f=bInfo[i];if(!f)return 0;const c=BA[i].currentTime+.05;let l=0,r=f.t.length-1;while(l<r){const m=l+r+1>>1;if(f.t[m]<=c)l=m;else r=m-1}return f.van+l}
const snel=()=>store.get("snel",1);
function zetBron(i,a,d,zi){
  const{hi,van}=delen(bk)[d];
  if(bInfo[i])URL.revokeObjectURL(bInfo[i].url);
  bInfo[i]={...a,d,hi,van,url:URL.createObjectURL(a.blob)};delete bInfo[i].blob;
  BA[i].src=bInfo[i].url;BA[i].defaultPlaybackRate=BA[i].playbackRate=snel();BA[i].currentTime=a.t[zi-van]||0;
}
async function bSpeel(hi,zi){
  const b=bk,beurt=++bBeurt;if(!b)return;
  if(now&&!now.paused)$("bPlay").click();                 // Spotify pauzeren
  BA.forEach(a=>a.pause());bWissel=false;bLaadt=true;bSpeelt=true;bVoorbereid=-1;zetPlaats(b,hi,zi);bToon();
  try{
    const d=deelVan(b,hi,zi),a=await maakAudio(b,d);if(beurt!==bBeurt||b!==bk)return;
    zetBron(bNu,a,d,zi);await BA[bNu].play();if(beurt!==bBeurt)return;
    bLaadt=false;mediaKaart();bVooruit();
  }catch(e){if(beurt===bBeurt){bLaadt=false;bSpeelt=false;if(e.name==="NotAllowedError")toast("Tik nog eens op afspelen.");else if(e.name!=="AbortError"){fail(e);if(e.stem)go("stem")}}}
  bToon();
}
function bPauze(){bBewaar();bBeurt++;bWissel=false;bLaadt=false;bSpeelt=false;BA.forEach(a=>a.pause());bSyncT=Date.now();boekSync().catch(()=>{});bToon()}
function bVerder(){
  if(!bk)return;const p=plaats(bk.id),f=bInfo[bNu];
  if(f&&f.hi===p.h&&f.stem===stem().id&&zinOp(bNu)===p.z&&!BA[bNu].ended){bBeurt++;if(now&&!now.paused)$("bPlay").click();bSpeelt=true;BA[bNu].play().then(bVooruit).catch(fail);mediaKaart();bToon();return}
  bSpeel(p.h,p.z);
}
const bKnop=()=>bSpeelt?bPauze():bVerder();
function bSprong(d){const p=plaats(bk.id);let hi=p.h,z=p.z+d;if(z<0){if(!hi)z=0;else{hi--;z=bk.hs[hi].z.length-1}}else if(z>=bk.hs[hi].z.length){if(hi+1>=bk.hs.length)return;hi++;z=0}bNaar(hi,z)}
function bHoofdstuk(d){const p=plaats(bk.id);bNaar(d<0&&p.z>2?p.h:Math.max(0,Math.min(bk.hs.length-1,p.h+d)),0)}
function bNaar(hi,zi){
  const f=bInfo[bNu];
  if(bSpeelt&&!bLaadt&&f&&f.d===deelVan(bk,hi,zi)){BA[bNu].currentTime=f.t[zi-f.van];zetPlaats(bk,hi,zi);return bToon()}
  if(bSpeelt)return bSpeel(hi,zi);
  zetPlaats(bk,hi,zi);bToon();
}
// De volgende stukken (ongeveer 20 minuten) alvast maken en oude geluidsbestanden opruimen
async function bVooruit(){
  const b=bk,f=bInfo[bNu];if(!b||!f||bVoorbereid===f.d)return;const d=bVoorbereid=f.d;let i=1;
  try{for(;i<=VOORUIT&&d+i<delen(b).length;i++){await maakAudio(b,d+i);if(b!==bk||bVoorbereid!==d)return}await audioWeg(b.id,x=>x>=d-12&&x<=d+VOORUIT+2)}
  catch(e){if(bVoorbereid===d){bVoorbereid=-1;if(i===1&&b===bk&&bSpeelt)toast("Het volgende stuk is nog niet klaar: "+e.message)}}
}
// Alleen tijdens het spelen, anders zou een oude plaats een nieuwere van een ander toestel overschrijven
function bBewaar(){if(bSpeelt&&bk&&bInfo[bNu]&&!bLaadt)zetPlaats(bk,bInfo[bNu].hi,zinOp(bNu))}
BA.forEach((a,i)=>{
  a.addEventListener("timeupdate",()=>{
    if(!bk||i!==bNu||!bSpeelt||bLaadt||!bInfo[i])return;
    const{hi,d}=bInfo[i],zi=zinOp(i),p=plaats(bk.id);
    if(p.h!==hi||p.z!==zi){zetPlaats(bk,hi,zi);bToon()}
    if(slaap&&slaap.op&&Date.now()>=slaap.op){slaap=null;return bPauze()}
    const rest=bInfo[i].duur-a.currentTime;
    if(bVoorbereid!==d&&rest>20&&Math.floor(a.currentTime)%30===0)bVooruit();
    if(rest<1.4&&!bWissel)bVolgende(i,d);
  });
  // Veiligheidsnet als de overgang niet op tijd lukte
  a.addEventListener("ended",()=>{if(bk&&i===bNu&&bSpeelt&&!bWissel&&!bLaadt)bVolgende(i,bInfo[i].d)});
  a.addEventListener("pause",()=>{if(bk&&i===bNu&&bSpeelt&&!bLaadt&&!bWissel&&!a.ended){bBewaar();bSpeelt=false;bToon()}});
});
async function bVolgende(i,d){
  const b=bk,beurt=bBeurt,hi=bInfo[i].hi,v=delen(b)[d+1];bWissel=true;
  if(!v){bWissel=false;bSpeelt=false;zetPlaats(b,hi,b.hs[hi].z.length-1,true);boekSync().catch(()=>{});return bToon()}
  if(slaap&&slaap.eind&&v.hi!==hi){slaap=null;BA[i].pause();bWissel=false;bSpeelt=false;zetPlaats(b,v.hi,v.van);boekSync().catch(()=>{});return bToon()}
  try{
    const a=await maakAudio(b,d+1);if(beurt!==bBeurt)return;
    zetBron(1-i,a,d+1,v.van);await BA[1-i].play();if(beurt!==bBeurt)return;
    bNu=1-i;zetPlaats(b,v.hi,v.van);mediaKaart();bVooruit();
  }catch(e){if(beurt===bBeurt){bSpeelt=false;zetPlaats(b,v.hi,v.van);fail(e)}}
  if(beurt===bBeurt){bWissel=false;bToon()}
}
function mediaKaart(){
  bInfo[bNu].stem=stem().id;
  if(!("mediaSession"in navigator))return;const m=navigator.mediaSession,b=bk;
  m.metadata=new MediaMetadata({title:b.hs[bInfo[bNu].hi].t,artist:b.titel,album:b.auteur||"",artwork:b.omslag?[{src:b.omslag,type:"image/jpeg"}]:[]});m.playbackState="playing";
  const z=(n,f)=>{try{m.setActionHandler(n,f)}catch{}};
  z("play",bVerder);z("pause",bPauze);z("previoustrack",()=>bHoofdstuk(-1));z("nexttrack",()=>bHoofdstuk(1));z("seekbackward",()=>bSprong(-1));z("seekforward",()=>bSprong(1));
}
function bStop(){if(bSpeelt)bPauze();bk=null;BA.forEach((a,i)=>{a.removeAttribute("src");if(bInfo[i])URL.revokeObjectURL(bInfo[i].url);bInfo[i]=null})}

/* ---------- Synchroniseren ---------- */
let bOverzicht=[],bSyncBezig=null,bSyncFout="";
function boekSync(){
  if(!sync())return Promise.resolve();
  return bSyncBezig=bSyncBezig||boekRonde().then(()=>{bSyncFout=""},e=>{bSyncFout=e.message;throw e}).finally(()=>{bSyncBezig=null});
}
async function boekRonde(){
  const s=sync(),vuil=store.get("plaatsVuil",{}),mijn=plaatsen(),stuur={};
  Object.keys(vuil).forEach(id=>{if(mijn[id])stuur[id]=mijn[id]});
  const j=await syncCall(s,{actie:"boeken",plaatsen:stuur,maand:maand(),verbruik:eigenVerbruik(),...(store.get("gkeyNieuw")?{spraak:store.get("gkey")}:{})});
  store.del("gkeyNieuw");if(j.spraak&&j.spraak!==store.get("gkey"))store.set("gkey",j.spraak);
  store.set("verbruikAnder",{m:maand(),n:j.verbruikAnder||0});
  const nu=plaatsen(),v=store.get("plaatsVuil",{});
  for(const[id,p]of Object.entries(j.plaatsen||{})){
    if(nu[id]&&stuur[id]&&nu[id].tijd===stuur[id].tijd)delete v[id];
    if((!nu[id]||p.tijd>nu[id].tijd)&&!(bk&&bk.id===id&&bSpeelt)){nu[id]=p;delete v[id]}
  }
  store.set("plaats",nu);store.set("plaatsVuil",v);
  const daar=new Map((j.boeken||[]).map(b=>[b.id,b]));bOverzicht=[...daar.values()];store.set("boekenDrive",bOverzicht);
  for(const b of await boekenHier()){
    if(daar.has(b.id)){if(!b.opDrive){b.opDrive=true;delete b.bron;await boekBewaar(b)}}
    else if(b.opDrive){if(!(bk&&bk.id===b.id&&bSpeelt))await boekWegHier(b.id)}
    else if(b.bron){
      const u=new Uint8Array(b.bron);let t="";for(let i=0;i<u.length;i+=32768)t+=String.fromCharCode(...u.subarray(i,i+32768));
      await syncCall(s,{actie:"boekErop",id:b.id,titel:b.titel,auteur:b.auteur,data:btoa(t)},true);
      const n=await boekLees(b.id);if(n){n.opDrive=true;delete n.bron;await boekBewaar(n)}
      bOverzicht.push({id:b.id,titel:b.titel,auteur:b.auteur});store.set("boekenDrive",bOverzicht);
    }
  }
  if(view==="boeken"||view==="boek"&&!bSpeelt)bToon(true);
}
async function haalBoek(id){
  const j=await syncCall(sync(),{actie:"boekOpen",id},true),t=atob(j.data),u=new Uint8Array(t.length);for(let i=0;i<t.length;i++)u[i]=t.charCodeAt(i);
  const b=await leesEpub(u.buffer);b.opDrive=true;await boekBewaar(b);return b;
}
async function boekWegHier(id){
  if(bk&&bk.id===id)bStop();
  await idb("boek","readwrite",s=>s.delete(id));await audioWeg(id);
  const a=plaatsen();delete a[id];store.set("plaats",a);const v=store.get("plaatsVuil",{});delete v[id];store.set("plaatsVuil",v);
}

/* ---------- Schermen ---------- */
const SVG={play:"M7 4v16l13-8z",pauze:"M6 4h4v16H6zM14 4h4v16h-4z",vorig:"M6 5h2v14H6zM20 5v14L9 12z",volg:"M16 5h2v14h-2zM4 5v14l11-7z"};
const duurTekst=t=>{const m=t/TEKENS_PER_MIN/snel();return m<1?"minder dan 1 min":m<60?Math.round(m)+" min":"ongeveer "+(m/60<10?String(Math.round(m/30)/2).replace(".",","):Math.round(m/60))+" uur"};
const wanneerB=t=>{const d=new Date(t),v=new Date();const u=d.toLocaleTimeString("nl-BE",{hour:"2-digit",minute:"2-digit"});if(d.toDateString()===v.toDateString())return"vandaag om "+u;v.setDate(v.getDate()-1);return(d.toDateString()===v.toDateString()?"gisteren":d.toLocaleDateString("nl-BE",{day:"numeric",month:"long"}))+" om "+u};
const omslagEl=b=>b.omslag?h("img",{class:"boekcov",src:b.omslag,alt:""}):h("div",{class:"boekcov leeg"},h("b",{},b.titel),h("span",{},b.auteur||""));
const voortgang=p=>h("div",{class:"bar"},h("i",{style:"width:"+(p||0)+"%"}));
async function boekenView(){
  const g=screen("boeken","Boeken"),hier=await boekenHier();if(g!==gen)return;
  bOverzicht=store.get("boekenDrive",[]);
  const ids=new Set(hier.map(b=>b.id)),alle=[...hier,...(sync()?bOverzicht.filter(b=>!ids.has(b.id)).map(b=>({...b,ver:true})):[])].map(b=>({b,p:plaatsen()[b.id]}));
  alle.sort((x,y)=>((y.p||{}).tijd||0)-((x.p||{}).tijd||0)||x.b.titel.localeCompare(y.b.titel));
  const kies=h("input",{type:"file",accept:".epub,application/epub+zip",multiple:true,hidden:true,onchange:()=>{voegToe([...kies.files]);kies.value=""}});
  const balk=h("div",{class:"boekbalk"},h("button",{class:"main",onclick:()=>kies.click()},"Boek toevoegen"),h("button",{onclick:()=>go("stem")},"Stem"),h("button",{onclick:()=>go("sync")},sync()?"Je toestellen":"Synchroniseren"),kies);
  if(!alle.length)return $("main").replaceChildren(balk,h("div",{class:"center"},h("p",{},"Je hebt nog geen boeken. Voeg een epub toe om ze te laten voorlezen.")));
  const top=alle[0].p&&alle[0].p.pct<100?alle.shift():null;
  const rest=(b,p)=>b.ver?(p?Math.round(p.pct)+"% beluisterd, in Drive":"In Drive"):!p?"Nog niet begonnen":p.pct>=100?"Uitgelezen":"Nog "+duurTekst(b.tekens*(1-p.pct/100));
  $("main").replaceChildren(balk,
    ...(bSyncFout?[h("p",{style:"color:var(--bad)"},bSyncFout)]:[]),
    ...(top?[h("div",{class:"verder"},omslagEl(top.b),h("div",{class:"tx"},h("div",{class:"sub"},"Verder luisteren"),h("div",{class:"nm groot"},top.b.titel),
      h("div",{},(top.b.hs?top.b.hs[top.p.h].t+", nog "+duurTekst(top.b.tekens*(1-top.p.pct/100)):Math.round(top.p.pct)+"% beluisterd")),voortgang(top.p.pct),h("div",{class:"sub"},"Gestopt "+wanneerB(top.p.tijd)+(top.p.naam?", "+top.p.naam.toLowerCase():""))),
      h("button",{class:"main rond",onclick:()=>bk&&bk.id===top.b.id&&bSpeelt?(bPauze(),boekenView()):openBoek(top.b.id,true)},bk&&bk.id===top.b.id&&bSpeelt?"Pauzeren":"Luister verder"))]:[]),
    ...(alle.length?[h("h2",{},"Je boeken"),h("div",{class:"boeken"},alle.map(({b,p})=>h("button",{class:"tile",onclick:()=>openBoek(b.id)},omslagEl(b),h("div",{class:"nm"},b.titel),voortgang(p&&p.pct),h("div",{class:"sub"},rest(b,p)))))]:[]));
}
async function voegToe(fs){
  for(const f of fs){
    toast("“"+f.name+"” inlezen…");
    try{
      if(f.size>30e6)throw new Error("Dit bestand is te groot (meer dan 30 MB).");
      const buf=await f.arrayBuffer(),b=await leesEpub(buf);
      if(await boekLees(b.id)){toast("“"+b.titel+"” staat er al bij.");continue}
      b.bron=buf;await boekBewaar(b);if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
      toast("“"+b.titel+"” is toegevoegd.");
    }catch(e){fail(e)}
  }
  if(view==="boeken")boekenView();
  boekSync().catch(e=>toast("Nog niet in je Drive: "+e.message));
}
async function openBoek(id,speel){
  try{
    let b=bk&&bk.id===id?bk:await boekLees(id);
    if(!b){toast("Boek ophalen uit je Drive…");b=await haalBoek(id);$("toast").hidden=true}
    if(bk!==b){bStop();bk=b}
    go("boek",id);if(speel&&!bSpeelt)bVerder();
  }catch(e){fail(e)}
}
let bGetoond="";
async function boekView(id){
  const g=screen("boek","",true);bGetoond="";
  if(!bk||bk.id!==id){const b=await boekLees(id);if(g!==gen)return;if(!b)return go("boeken");bStop();bk=b}
  $("title").textContent=bk.titel;
  const lijst=h("nav",{class:"hs",ariaLabel:"Hoofdstukken"});let deel="";
  bk.hs.forEach((x,i)=>{if(x.d&&x.d!==deel){deel=x.d}lijst.append(h("button",{onclick:()=>bNaar(i,0)},h("span",{},x.t),h("span",{class:"sub"})))});
  const sel=h("select",{id:"hsSel",ariaLabel:"Hoofdstuk",onchange:()=>bNaar(+sel.value,0)},bk.hs.map((x,i)=>h("option",{value:i},x.t)));
  $("main").replaceChildren(h("div",{class:"lezen"},lijst,h("div",{class:"tekst"},sel,h("h2",{id:"hsT"}),h("div",{id:"zin"}),
    h("p",{class:"sub"},"Tik op een zin om vanaf daar te luisteren."),h("p",{},h("button",{onclick:verwijderBoek},"Boek verwijderen")))));
  bToon();if(!bSpeelt)boekSync().catch(()=>{});
}
async function verwijderBoek(){
  const b=bk;if(!b||!confirm("“"+b.titel+"” verwijderen"+(b.opDrive&&sync()?" van al je toestellen en uit je Drive?":" van dit toestel?")))return;
  try{if(b.opDrive&&sync()){await syncCall(sync(),{actie:"boekWeg",id:b.id});store.set("boekenDrive",store.get("boekenDrive",[]).filter(x=>x.id!==b.id))}
    await boekWegHier(b.id);if(history.state)history.back();else boekenView()}catch(e){fail(e)}
}
function bToon(alles){
  if(view==="boeken"){if(alles)boekenView();return}
  if(view!=="boek"||!bk||!$("zin"))return;
  const p=plaats(bk.id),hs=bk.hs[p.h]||bk.hs[0],k=bk.id+p.h;
  if(bGetoond!==k){
    bGetoond=k;$("hsT").textContent=hs.t;$("hsSel").value=p.h;
    $("zin").replaceChildren(...hs.z.flatMap((z,i)=>[h("button",{class:"zin",onclick:()=>bNaar(p.h,i)},z.t),z.e?h("br"):" "]));
    document.querySelectorAll(".hs button").forEach((b,i)=>{b.classList.toggle("on",i===p.h);b.lastChild.textContent=i<p.h?"Beluisterd":i===p.h?"Bezig":duurTekst(bk.hs[i].n);if(i===p.h)b.scrollIntoView({block:"center"})});
  }
  const zs=document.querySelectorAll(".zin");zs.forEach((e,i)=>{e.classList.toggle("nu",i===p.z);e.classList.toggle("oud",i<p.z)});
  if(zs[p.z]&&!document.hidden)zs[p.z].scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
  const rest=hs.z.slice(p.z).reduce((s,z)=>s+z.t.length+1,0);
  $("bfBalk").style.width=p.z/hs.z.length*100+"%";$("bfRest").textContent="Nog "+duurTekst(rest)+" in dit hoofdstuk";$("bfPct").textContent=Math.round(procent(bk,p))+"% van het boek";
  $("bfPlay").innerHTML=ico(bSpeelt?SVG.pauze:SVG.play);$("bfPlay").ariaLabel=bSpeelt?"Pauzeren":"Afspelen";$("bfStatus").textContent=bLaadt?"Stem laden…":stem().naam;
  $("bfSnel").textContent=String(snel()).replace(".",",")+"×";$("bfSlaap").textContent=!slaap?"Slaaptimer":slaap.eind?"Einde hoofdstuk":"Stopt over "+Math.max(1,Math.ceil((slaap.op-Date.now())/60000))+" min";
}
function volgSnel(){const i=SNELHEDEN.indexOf(snel());store.set("snel",SNELHEDEN[(i+1)%SNELHEDEN.length]);BA.forEach(a=>a.defaultPlaybackRate=a.playbackRate=snel());bToon()}
function volgSlaap(){const m=!slaap?15:slaap.m===15?30:slaap.m===30?60:slaap.m===60?"e":0;slaap=!m?null:m==="e"?{eind:true}:{m,op:Date.now()+m*60000};bToon()}
function boekVoet(){
  const kn=(id,label,d,f)=>{const b=h("button",{id,ariaLabel:label,onclick:f});if(d)b.innerHTML=ico(d);return b};
  $("foot").after(h("footer",{id:"bfoot"},h("div",{class:"bfTop sub"},h("div",{class:"bar"},h("i",{id:"bfBalk"})),h("span",{id:"bfRest"})),
    h("div",{class:"tx"},h("span",{class:"nm",id:"bfPct"}),h("span",{class:"sub",id:"bfStatus"})),
    h("div",{class:"ctl"},kn("bfV","Vorig hoofdstuk",SVG.vorig,()=>bHoofdstuk(-1)),kn("bfZ","Vorige zin","M15 5l1.5 1.5L11 12l5.5 5.5L15 19l-7-7z",()=>bSprong(-1)),h("button",{id:"bfPlay",class:"main",onclick:bKnop}),kn("bfW","Volgende zin","M9 5L7.5 6.5 13 12l-5.5 5.5L9 19l7-7z",()=>bSprong(1)),kn("bfN","Volgend hoofdstuk",SVG.volg,()=>bHoofdstuk(1))),
    h("div",{class:"bfX"},h("button",{id:"bfSnel",ariaLabel:"Snelheid",onclick:volgSnel}),h("button",{id:"bfSlaap",onclick:volgSlaap}))));
}
let proef=null;
function stemView(){
  screen("stem","Stem kiezen",true);
  const inp=h("input",{id:"gkey",type:"password",value:store.get("gkey",""),autocomplete:"off",placeholder:"Begint met AIza"});
  const luister=async s=>{try{if(bSpeelt)bPauze();const r=await spreek("<speak>Goedemorgen. Zo klinkt deze stem als ze je boek voorleest.</speak>",s.id);if(proef)proef.pause();proef=new Audio(URL.createObjectURL(new Blob([r.mp3],{type:"audio/mpeg"})));proef.playbackRate=snel();await proef.play()}catch(e){fail(e)}};
  $("main").replaceChildren(h("div",{class:"form"},
    h("p",{},"De stemmen komen van Google Cloud. De tekst van je boek gaat daarvoor naar Google. Het geluid wordt in stukken van ongeveer 3 minuten geladen, telkens een twintigtal minuten vooruit, zodat het blijft spelen als je scherm uit is."),
    ...STEMMEN.map(s=>h("div",{class:"row"+(stem().id===s.id?" on":"")},h("div",{class:"tx"},h("div",{class:"nm"},s.naam),h("div",{class:"sub"},s.id)),h("button",{onclick:()=>luister(s)},"Beluister"),h("button",{class:stem().id===s.id?"":"main",onclick:()=>{if(bSpeelt)bPauze();store.set("stem",s.id);stemView()}},stem().id===s.id?"Gekozen":"Kiezen"))),
    h("h2",{},"Je Google-sleutel"),
    h("form",{onsubmit:e=>{e.preventDefault();const v=inp.value.trim();if(!/^[\w-]{30,}$/.test(v))return toast("Deze sleutel klopt niet. Kopieer hem opnieuw uit Google Cloud.");store.set("gkey",v);store.set("gkeyNieuw",true);boekSync().catch(()=>{});toast("Bewaard. Tik op Beluister om te testen.")}},
      h("p",{},"Nog geen sleutel? Volg de ",h("a",{href:"https://github.com/svenmeirte-svg/spotifylight/blob/main/sync/GOOGLE-CLOUD.md",target:"_blank",rel:"noopener"},"stappen voor Google Cloud"),"."),
      h("label",{htmlFor:"gkey"},"Sleutel"),inp,h("p",{},h("button",{class:"main"},"Bewaren")),
      h("p",{class:"sub"},sync()?"De sleutel wordt ook in je eigen Google-script bewaard, zodat je hem maar op één toestel hoeft in te vullen.":"De sleutel blijft op dit toestel.")),
    h("h2",{},"Verbruik deze maand"),h("p",{},verbruik().toLocaleString("nl-BE")+" van "+LIMIET.toLocaleString("nl-BE")+" tekens"),voortgang(Math.min(100,verbruik()/LIMIET*100)),
    h("p",{class:"sub"},"De app stopt bij "+LIMIET.toLocaleString("nl-BE")+" tekens. Google rekent pas kosten aan boven 4 miljoen tekens per maand.")));
}
addEventListener("visibilitychange",()=>{if(document.hidden){bBewaar();boekSync().catch(()=>{})}else{bToon();if(view==="boeken")boekSync().catch(()=>{})}});
addEventListener("pagehide",()=>bBewaar());
