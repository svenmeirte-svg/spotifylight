"use strict";
/* SpotifyRetro: cassettedeck, VU-meter en klok bovenop de gewone app.
   Gebruikt dezelfde boeken.js en dezelfde bewaarde gegevens als SpotifyLight. */
const RUSTIG=matchMedia("(prefers-reduced-motion: reduce)"),NS="http://www.w3.org/2000/svg";
const svg=(html,box,klas)=>{const e=document.createElementNS(NS,"svg");e.setAttribute("viewBox",box);e.setAttribute("aria-hidden","true");if(klas)e.setAttribute("class",klas);e.innerHTML=html;return e};

/* ---------- Onderdelen ---------- */
const SCHAAL=[[-20,-46],[-10,-31],[-7,-21],[-5,-12],[-3,0],[0,13.5],[3,25],[5,34],[10,46]];   // dB en hoek in graden, afgelezen van beelden/vu-meter.webp
const RUST=-46,DRAAIPUNT=" 373 526)";
const beeldEl=(naam,klas)=>h("img",{src:"beelden/"+naam+".webp",alt:"",class:klas||"",draggable:false});
function maakVu(){
  const e=h("div",{class:"vu"},beeldEl("vu-meter"),svg('<g class="naald" transform="rotate('+RUST+DRAAIPUNT+'"><path d="M378 484L376 208H372L368 484z" transform="translate(5 5)" opacity=".18"/><path d="M368 484L371 208H375L378 484z" fill="#17120d"/></g>',"0 0 747 606"));
  e.setAttribute("aria-hidden","true");return e;
}
const CIJFER=["abcdef","bc","abged","abgcd","fgbc","afgcd","afgedc","abc","abcdefg","abcdfg"];
function maakKlok(onder){
  let s="";
  for(const x of[2,29,68,95]){
    const H=y=>"M"+(x+3)+" "+y+"l2 -2h12l2 2l-2 2h-12z",V=(dx,y)=>"M"+(x+dx)+" "+y+"l2 2v11l-2 2l-2 -2v-11z";
    for(const[k,d]of Object.entries({a:H(4),g:H(20),d:H(36),f:V(2,4.5),b:V(20,4.5),e:V(2,20.5),c:V(20,20.5)}))s+='<path data-k="'+k+'" d="'+d+'"/>';
  }
  const e=h("div",{class:"klok"},svg(s+'<circle cx="59" cy="13" r="2.3"/><circle cx="58" cy="27" r="2.3"/>',"0 0 122 40"),onder&&h("div",{},onder));
  const ps=[...e.querySelectorAll("path")];let was="";
  // links en rechts: minuten en seconden, of uren en minuten
  e.zet=(l,r)=>{const t=String(Math.min(99,l)).padStart(2,"0")+String(r).padStart(2,"0");if(t!==was){was=t;ps.forEach((p,i)=>p.setAttribute("opacity",CIJFER[+t[Math.floor(i/7)]].includes(p.dataset.k)?1:.09))}};
  e.zet(0,0);return e;
}
function maakCassette(){
  const im=h("img",{alt:""}),t=h("span"),a=beeldEl("spoel","spoel l"),b=beeldEl("spoel","spoel r");
  // De spoelen liggen boven het venster: dat heeft zelf vaste tandjes die anders voor de draaiende spoel staan
  const e=h("div",{class:"cas"},beeldEl("cassette"),h("div",{class:"etiket"},h("div",{class:"art"},im),h("div",{class:"lbl"},t)),h("div",{class:"raam"},h("i",{class:"l"}),h("i",{class:"r"}),beeldEl("venster"),a,b));e.setAttribute("aria-hidden","true");
  e.zet=(naam,src)=>{t.textContent=naam;im.hidden=!src;if(src&&im.getAttribute("src")!==src)im.src=src};
  e.spoelen=[a,b];return e;
}
const deel=onder=>({cas:maakCassette(),vu:maakVu(),klok:maakKlok(onder)});

/* ---------- Muziek ---------- */
let M,B;
const rustLijst=()=>lists().find(l=>l.uri===store.get("retroLijst"))||lists()[0];
function dekMuziek(){
  const thuis=view==="home",f=$("foot"),l=now?lists().find(x=>x.uri===now.ctx):rustLijst();
  f.classList.toggle("dek",thuis);f.hidden=!(now||thuis&&l);if(!M)return;
  if(now&&l&&store.get("retroLijst")!==l.uri)store.set("retroLijst",l.uri);
  M.cas.zet(l?l.name:now?now.sub||now.name:"",l&&l.img||now&&now.img||"");
  if(now||!l)return;
  $("fImg").src=l.img||"";$("fName").textContent=l.name;$("fSub").textContent=l.type==="show"?"Podcast":"Klaar om te spelen";
  $("bPlay").dataset.p="rust";$("bPlay").innerHTML=ico(SVG.play);$("bPlay").ariaLabel=l.type==="show"?"Afleveringen":"Afspelen";
  if(!$("bPrev").innerHTML){$("bPrev").innerHTML=ico(SVG.vorig);$("bPrev").ariaLabel="Vorige";$("bNext").innerHTML=ico(SVG.volg);$("bNext").ariaLabel="Volgende"}
  $("seek").value=0;$("tPos").textContent="0:00";$("tDur").textContent="0:00";
}

/* ---------- Boeken ---------- */
let dekId=null;
async function pakBoek(id){
  let b=bk&&bk.id===id?bk:await boekLees(id);
  if(!b){toast("Boek ophalen uit je Drive…");b=await haalBoek(id);$("toast").hidden=true}
  if(bk!==b){bStop();bk=b}return b;
}
const metBoek=f=>async()=>{const id=dekId;if(!id)return;try{const anders=!bk||bk.id!==id;await pakBoek(id);f();anders?boekenView():tekenBoekdek()}catch(e){fail(e)}};
function tekenBoekdek(){
  if(view!=="boeken"||!dekId||!$("bdSpeel"))return;
  const eigen=bk&&bk.id===dekId,p=plaatsen()[dekId]||{h:0,pct:0},b=eigen?bk:dekBoek,speelt=eigen&&bSpeelt;
  $("bdSpeel").replaceChildren(svg('<path fill="currentColor" d="'+(speelt?SVG.pauze:SVG.play)+'"/>',"0 0 24 24"),speelt?"Pauzeren":p.tijd?"Luister verder":"Begin te luisteren");
  $("bdSpeel").classList.toggle("speelt",!!speelt);
  $("bdSub").textContent=eigen&&bLaadt?"Stem laden…":speelt?(b.hs[p.h]||b.hs[0]).t:p.pct>=100?"Uitgelezen":p.tijd?(b.hs&&b.hs[p.h]?b.hs[p.h].t+", ":"")+"gestopt "+wanneerB(p.tijd)+(p.naam?", "+p.naam.toLowerCase():""):"Nog niet begonnen";
  const min=b.tekens?Math.round(b.tekens*(1-Math.min(100,p.pct)/100)/TEKENS_PER_MIN/snel()):0;B.klok.zet(Math.floor(min/60),min%60);B.klok.hidden=!b.tekens;
  $("bdBalk").style.width=p.pct+"%";
}
let dekBoek=null;
// Vervangt het overzicht uit boeken.js
async function boekenView(){
  const g=view==="boeken"?gen:screen("boeken","Boeken"),hier=await boekenHier();if(g!==gen)return;
  bOverzicht=store.get("boekenDrive",[]);
  const ids=new Set(hier.map(b=>b.id)),alle=[...hier,...(sync()?bOverzicht.filter(b=>!ids.has(b.id)).map(b=>({...b,ver:true})):[])].map(b=>({b,p:plaatsen()[b.id]}));
  const top=(bk&&bSpeelt&&alle.find(x=>x.b.id===bk.id))||[...alle].sort((x,y)=>((y.p||{}).tijd||0)-((x.p||{}).tijd||0))[0];
  alle.sort((x,y)=>x.b.titel.localeCompare(y.b.titel));
  const rest=(b,p)=>b.ver&&!p?"In Drive":!p?"Niet begonnen":p.pct>=100?"Uitgelezen":b.tekens?"Nog "+duurTekst(b.tekens*(1-p.pct/100)).replace("ongeveer ","± "):Math.round(p.pct)+"% beluisterd";
  const k=$("kop");k.textContent=bSyncFout||"Je boeken";k.classList.toggle("fout",!!bSyncFout);
  const d=$("bdek");d.hidden=!top;dekId=top?top.b.id:null;dekBoek=top&&top.b;
  if(top){
    const o=omslagEl(top.b);o.classList.add("hoes");o.onclick=()=>openBoek(dekId);
    B.cas.zet(top.b.titel,top.b.omslag);
    const kn=(naam,pad,f)=>{const e=h("button",{class:"toets",ariaLabel:naam,style:"grid-column:span 2",onclick:metBoek(f)});e.innerHTML=ico(pad);return e};
    d.replaceChildren(o,B.cas,B.vu,B.klok,h("div",{class:"tx"},h("div",{class:"nm"},top.b.titel),h("div",{class:"sub",id:"bdSub"})),
      h("div",{class:"seek"},h("div",{class:"bar",style:"flex:1;max-width:none;margin:0;background:#050606;height:6px"},h("i",{id:"bdBalk",style:"background:#ffb04a"}))),
      h("div",{class:"ctl"},h("button",{class:"main",id:"bdSpeel",onclick:metBoek(bKnop)}),kn("Vorig hoofdstuk",SVG.vorig,()=>bHoofdstuk(-1)),kn("Volgend hoofdstuk",SVG.volg,()=>bHoofdstuk(1))));
  }
  $("main").replaceChildren(alle.length?h("div",{class:"boeken"},alle.map(({b,p})=>h("button",{class:"tile"+(b.id===dekId?" on":""),onclick:()=>openBoek(b.id)},omslagEl(b),h("div",{class:"nm"},b.titel),h("div",{class:"sub"},rest(b,p))))):h("div",{class:"center"},h("p",{},"Je hebt nog geen boeken. Voeg een epub toe om ze te laten voorlezen."),h("button",{class:"main",onclick:()=>boekKeuze.click()},"Boek toevoegen")));
  tekenBoekdek();fit();
}
const bToonBasis=bToon;
bToon=function(alles){bToonBasis(alles);tekenBoekdek()};

/* ---------- Boek toevoegen ---------- */
let boekKeuze;
const boekKnop=()=>h("button",{ariaLabel:"Toevoegen: Boeken",onclick:()=>boekKeuze.click()},"Toevoegen");
async function telBoeken(){
  const n=new Set([...(await boekenHier()),...(sync()?store.get("boekenDrive",[]):[])].map(b=>b.id)).size,e=$("aantalBoeken");
  if(e)e.textContent=n?n+(n===1?" boek":" boeken"):"Nog geen boeken";
}

/* ---------- Schermwissel ---------- */
function retroScherm(naam){
  document.body.dataset.v=naam;scrollTo(0,0);
  const muziek=naam==="home";$("bdek").hidden=true;
  $("kop").textContent=muziek?"Je afspeellijsten":"Je boeken";$("kop").classList.remove("fout");
  dekMuziek();
}
// Hoogte van de hoezen: zo groot als het rek toelaat
function fit(){
  const m=$("main"),th=Math.max(110,Math.min(230,m.clientHeight-84,innerWidth<=940&&innerHeight>innerWidth?190:999));
  m.style.setProperty("--th",th+"px");m.style.setProperty("--tw",th+"px");
}

/* ---------- Beweging ---------- */
// Boeken: het volume komt uit het geluidsbestand zelf. Muziek: Spotify geeft het geluid niet vrij, dus de wijzer wordt nagebootst.
const STAP=.04;let golf={url:"",db:null};
async function meetGolf(url){
  if(golf.url===url)return;golf={url,db:null};
  try{
    const buf=await new OfflineAudioContext(1,1,24000).decodeAudioData(await(await fetch(url)).arrayBuffer()),x=buf.getChannelData(0),n=Math.round(buf.sampleRate*STAP),r=[];
    for(let i=0;i+n<=x.length;i+=n){let s=0;for(let j=i;j<i+n;j+=2)s+=x[j]*x[j];r.push(Math.sqrt(s*2/n))}
    const nul=[...r].sort((a,b)=>a-b)[Math.floor(r.length*.9)]||1;
    if(golf.url===url)golf.db=r.map(v=>20*Math.log10(Math.max(v,1e-5)/nul));
  }catch(e){console.warn(e)}
}
function hoek(db){
  if(db<=-20)return RUST;
  for(let i=1;i<SCHAAL.length;i++){const[a,x]=SCHAAL[i-1],[b,y]=SCHAAL[i];if(db<=b)return x+(y-x)*(db-a)/(b-a)}
  return 46;
}
function tempo(uri){let n=0;for(const c of uri||"")n=(n*31+c.charCodeAt(0))%997;return 92+n%46}
let naald=RUST,draai=0,tijd=0,praat=.7,wissel=0,vorigeT=0;
function doel(dt){
  if(view==="boeken"){
    const f=bInfo[bNu];if(!(bk&&bk.id===dekId&&bSpeelt&&!bLaadt&&f&&!BA[bNu].paused))return null;
    meetGolf(f.url);return golf.db?hoek(golf.db[Math.floor(BA[bNu].currentTime/STAP)]??-60):RUST;
  }
  if(!now||now.paused)return null;tijd+=dt;
  if(now.ep){wissel-=dt;if(wissel<0){wissel=.09+Math.random()*.16;praat=Math.random()<.16?0:.45+Math.random()*.5}return-44+64*praat}
  const b=tijd*tempo(now.uri)/60,f=b%1,m=Math.floor(b)%4;
  return-24+50*Math.min(1.1,Math.exp(-f*4.2)*[1,.7,.88,.7][m]+Math.exp(-((f+.5)%1)*7)*.35)+5*Math.sin(tijd*.7);
}
function beeld(t){
  requestAnimationFrame(beeld);const dt=Math.min(.05,(t-vorigeT)/1000);vorigeT=t;
  const D=view==="home"?M:view==="boeken"&&dekId?B:null;if(!D)return;
  const d=doel(dt),aan=d!==null;
  if(RUSTIG.matches)naald=aan?0:RUST;
  else naald+=((aan?d:RUST)-naald)*Math.min(1,dt/(aan&&d>naald?.07:.16));
  D.vu.querySelector(".naald").setAttribute("transform","rotate("+naald.toFixed(2)+DRAAIPUNT);
  if(aan&&!RUSTIG.matches){draai=(draai+dt*110)%360;D.cas.spoelen.forEach(s=>s.style.transform="rotate("+draai+"deg)")}
  if(D===M){const s=Math.floor(posNow()/1000);s<6000?M.klok.zet(Math.floor(s/60),s%60):M.klok.zet(Math.floor(s/3600),Math.floor(s/60)%60)}
}
function retroStart(){
  boekKeuze=h("input",{type:"file",accept:".epub,application/epub+zip",multiple:true,hidden:true,onchange:async()=>{const fs=[...boekKeuze.files];boekKeuze.value="";await voegToe(fs);telBoeken()}});
  document.body.append(boekKeuze);M=deel();B=deel("uur nog te gaan");
  $("fImg").classList.add("hoes");$("fImg").after(M.cas,M.vu,M.klok);
  const basis=$("bPlay").onclick;
  $("bPlay").onclick=()=>{if(now)return basis();const l=rustLijst();if(l)l.type==="show"?go("show",l.uri):playList(l)};
  $("main").addEventListener("wheel",e=>{const m=$("main");if(/^(home|boeken)$/.test(view)&&!e.deltaX&&m.scrollWidth>m.clientWidth){m.scrollLeft+=e.deltaY;e.preventDefault()}},{passive:false});
  requestAnimationFrame(beeld);
}
