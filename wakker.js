"use strict";
/* Muziek laten doorspelen met het scherm uit. Gedeeld door SpotifyLight en SpotifyRetro.
   Tussen twee nummers van Spotify valt er even geen geluid. Op Android stopt Chrome dan zijn afspeeldienst, en met het
   scherm uit mag die niet opnieuw starten: het volgende nummer blijft stil. Daarom loopt er onder de muziek een toon mee
   die je niet hoort (30 Hz, ongeveer -57 dB). Helemaal stil mag niet, want dat telt voor Chrome niet als geluid.
   Korter dan 5 seconden ook niet, want dan krijgt het geen afspeelmelding. */
const wakker=new Audio();wakker.loop=true;
let wakkerT=null,kaartNu="";
function wakkerBron(){
  const R=8000,n=R*20,d=new DataView(new ArrayBuffer(44+n*2)),s=(p,t)=>[...t].forEach((c,i)=>d.setUint8(p+i,c.charCodeAt(0)));
  s(0,"RIFF");d.setUint32(4,36+n*2,true);s(8,"WAVEfmt ");d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);
  d.setUint32(24,R,true);d.setUint32(28,R*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);s(36,"data");d.setUint32(40,n*2,true);
  for(let i=0;i<n;i++)d.setInt16(44+i*2,Math.round(66*Math.sin(2*Math.PI*30*i/R)),true);
  return URL.createObjectURL(new Blob([d.buffer],{type:"audio/wav"}));
}
function wakkerAan(){
  clearTimeout(wakkerT);wakkerT=null;if(!wakker.src)wakker.src=wakkerBron();
  if(wakker.paused)wakker.play().catch(e=>console.warn("wakker",e));
}
function wakkerUit(ms){
  if(wakker.paused||(wakkerT&&ms))return;clearTimeout(wakkerT);wakkerT=null;
  if(ms)wakkerT=setTimeout(()=>{wakkerT=null;wakker.pause()},ms);else wakker.pause();
}
// Bij een tik: de browser laat geluid alleen dan starten. Komt er geen muziek, dan stopt de toon na een minuut.
function wakkerTik(){if(isLocal()&&wakker.paused){wakkerAan();wakkerUit(60000)}}
// Na elke melding van de speler. Tussen twee nummers meldt Spotify soms even "gepauzeerd", dus niet meteen stoppen.
function wakkerVolg(){
  if(!isLocal()||bSpeelt||!now)wakkerUit(0);else if(now.paused)wakkerUit(20000);else wakkerAan();
  muziekKaart();
}
// De toon speelt in de pagina zelf, dus ook de bediening op het vergrendelscherm moet van hier komen
function muziekKaart(){
  if(!("mediaSession"in navigator))return;const m=navigator.mediaSession,z=(n,f)=>{try{m.setActionHandler(n,f)}catch{}};
  if(!isLocal()||bSpeelt||!now){if(kaartNu){kaartNu="";z("seekto",null);try{m.setPositionState()}catch{}if(!bSpeelt){m.metadata=null;m.playbackState="none"}}return}
  const k=now.uri+now.name+now.img;
  if(k!==kaartNu){
    kaartNu=k;m.metadata=new MediaMetadata({title:now.name,artist:now.sub,artwork:now.img?[{src:now.img}]:[]});
    z("play",()=>now&&now.paused&&$("bPlay").onclick());z("pause",()=>now&&!now.paused&&$("bPlay").onclick());
    z("previoustrack",()=>$("bPrev").onclick());z("nexttrack",()=>$("bNext").onclick());z("seekbackward",null);z("seekforward",null);
    z("seekto",e=>!bSpeelt&&seekTo(e.seekTime*1000));
  }
  m.playbackState=now.paused?"paused":"playing";
  if(now.dur)try{m.setPositionState({duration:now.dur/1000,position:Math.min(now.dur,posNow())/1000,playbackRate:1})}catch{}
}
