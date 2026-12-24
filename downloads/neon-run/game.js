import {Race,FAR,DURATION,SPEEDS} from './engine.js';
import {GameAudio} from './audio.js?v=2';
const sound=new GameAudio();
const $=id=>document.getElementById(id);
const canvas=$('scene'),ctx=canvas.getContext('2d',{alpha:false}),race=new Race();
const runner=new Image(),city=new Image();runner.src='./runner.webp';city.src='./city.webp';
let W=1,H=1,DPR=1,now=0,last=performance.now(),idle=0,prevMode=race.mode,noticeTime=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const overlayNames=['intro','result','paused'];
function visible(name){for(const id of overlayNames)$(id).classList.toggle('hidden',id!==name)}
function safeStorageGet(){try{return Number(localStorage.getItem('neon-run-best')||0)}catch{return 0}}
function safeStorageSet(v){try{localStorage.setItem('neon-run-best',String(v))}catch{}}
let best=safeStorageGet();function timeFormat(t){const s=Math.max(0,Math.floor(t));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
function syncBest(){$('best').textContent=timeFormat(best)}
syncBest();
function resize(){DPR=Math.min(2,devicePixelRatio||1);W=canvas.clientWidth;H=canvas.clientHeight;canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);ctx.setTransform(DPR,0,0,DPR,0,0)}
window.addEventListener('resize',resize);resize();
function start(){race.start();sound.start(race.level);prevMode='running';visible(null);$('vignette').classList.remove('hit');$('status').textContent='挑战开始，60秒内躲避障碍！';$('game').focus({preventScroll:true});note('挑战开始！');updateHUD()}
function home(){sound.home();race.reset();prevMode='ready';visible('intro');$('vignette').classList.remove('hit');updateHUD();$('startBtn').focus()}
function pause(){if(race.mode==='running'){race.pause();sound.pause();prevMode='paused';visible('paused');$('status').textContent='暂停';$('resumeBtn').focus()}else if(race.mode==='paused'){race.resume();sound.resume();prevMode='running';visible(null);$('game').focus({preventScroll:true});$('status').textContent='继续挑战'}updateHUD()}
function result(){
  sound.finish(race.mode);
  best=Math.max(best,race.elapsed);safeStorageSet(best);syncBest();
  const win=race.mode==='won',card=$('result').querySelector('.result-card');
  card.classList.toggle('win',win);card.classList.toggle('lose',!win);
  $('resultSymbol').textContent=win?'✓':'!';
  $('resultEyebrow').textContent=win?'任务完成':'挑战中断';
  $('resultTitle').textContent=win?'挑战成功！':'撞上障碍了';
  $('resultMessage').textContent=win?'你成功在霓虹城中坚持了 60 秒！':'换条赛道，或适当减速，再来一次。';
  $('resultTime').textContent=race.elapsed.toFixed(1)+'s';$('resultDistance').textContent=Math.round(race.distance*.1)+'m';$('resultCoins').textContent=race.coins;
  if(!win)$('vignette').classList.add('hit');
  visible('result');$('status').textContent=win?'挑战成功！':'挑战失败，撞上障碍。';$('retryBtn').focus({preventScroll:true});
}
function note(message){$('velocityNote').textContent=message;$('velocityNote').classList.add('show');noticeTime=now+1300}
function action(a){
  if(a==='pause'){pause();return}
  if(a==='mute'){toggleSound();return}
  if(race.mode!=='running')return;
  if(a==='left'||a==='right'){race.move(a==='left'?-1:1)}
  if(a==='up'||a==='down'){const old=race.level;race.changeSpeed(a==='up'?1:-1);if(old!==race.level){sound.setLevel(race.level);note((a==='up'?'加速':'减速')+' · '+race.speed.km+' KM/H')}}
  updateHUD();
}
function syncSound(){const btn=$('soundBtn');btn.classList.toggle('muted',sound.muted);btn.setAttribute('aria-pressed',String(sound.muted));btn.setAttribute('aria-label',sound.muted?'打开声音':'关闭声音');btn.title=(sound.muted?'打开声音':'关闭声音')+' / M';$('soundLabel').textContent=sound.muted?'声音已关':'声音已开'}
function toggleSound(){sound.setMuted(!sound.muted);syncSound()}
syncSound();
$('soundBtn').addEventListener('click',toggleSound);
const mapping={KeyM:'mute',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',KeyP:'pause',Escape:'pause',KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down'};
window.addEventListener('keydown',e=>{
  const a=mapping[e.code];
  if(a){e.preventDefault();if(e.repeat&&(a==='pause'||a==='left'||a==='right'||a==='mute'))return;action(a);document.querySelectorAll('[data-action="'+a+'"]').forEach(b=>b.classList.add('pressed'))}
  if(e.code==='Space'){
    e.preventDefault();if(e.repeat)return;
    if(race.mode==='ready'||race.mode==='lost'||race.mode==='won')start();else if(race.mode==='paused')pause();
  }
});
window.addEventListener('keyup',e=>{const a=mapping[e.code];if(a)document.querySelectorAll('[data-action="'+a+'"]').forEach(b=>b.classList.remove('pressed'))});
document.querySelectorAll('[data-action]').forEach(b=>b.addEventListener('click',()=>action(b.dataset.action)));
$('startBtn').addEventListener('click',start);$('retryBtn').addEventListener('click',start);$('restartBtn').addEventListener('click',start);$('homeBtn').addEventListener('click',home);$('pauseHomeBtn').addEventListener('click',home);$('resumeBtn').addEventListener('click',pause);$('pauseBtn').addEventListener('click',pause);
window.addEventListener('blur',()=>{if(race.mode==='running')pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&race.mode==='running')pause()});
let touchX=0,touchY=0;
canvas.addEventListener('pointerdown',e=>{touchX=e.clientX;touchY=e.clientY;canvas.setPointerCapture?.(e.pointerId)});
canvas.addEventListener('pointerup',e=>{const x=e.clientX-touchX,y=e.clientY-touchY;if(Math.abs(x)>35&&Math.abs(x)>Math.abs(y))action(x<0?'left':'right');else if(Math.abs(y)>35)action(y<0?'up':'down')});
canvas.style.touchAction='none';
function updateHUD(){
  const remaining=Math.max(0,DURATION-race.elapsed),tenths=Math.max(0,Math.ceil(remaining*10-1e-8));
  const whole=Math.floor(tenths/10),fraction=tenths%10;
  $('timer').innerHTML=timeFormat(whole)+'<span>.'+fraction+'</span>'; $('timer').classList.toggle('critical',remaining<=10&&race.mode==='running');
  $('timerBar').style.width=(remaining/DURATION*100)+'%';$('speed').textContent=race.speed.km;$('distance').textContent=Math.round(race.distance*.1);$('coins').textContent=race.coins;
  [...$('speedBars').children].forEach((b,i)=>b.classList.toggle('on',i<=race.level));
  [...document.querySelector('.lane-hud').children].forEach((b,i)=>b.classList.toggle('active',i===race.lane));
  $('pauseBtn').disabled=race.mode!=='running'&&race.mode!=='paused';
}
function polygon(pts,fill,stroke=null,lw=1){ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke()}}
function line(x1,y1,x2,y2,c,width=1,glow=0){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=c;ctx.lineWidth=width;if(glow){ctx.shadowColor=c;ctx.shadowBlur=glow}ctx.stroke();ctx.shadowBlur=0}
function ellipse(x,y,rx,ry,fill){ctx.beginPath();ctx.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill()}
let horizon=0,playerY=0,roadHalf=0,cx=0;
function geometry(){
  cx=W/2;horizon=H*.505;playerY=H*.855;roadHalf=Math.min(W*.39,H*.65);
  if(W/H<.85)roadHalf=W*.435;
}
function project(z,lane=1){
  const raw=1/(1+z/220),farScale=1/(1+FAR/220),p=(raw-farScale)/(1-farScale);
  const half=roadHalf*(.017+Math.max(.0,p)*.983);
  return{x:cx+(lane-1)*2*half/3,y:horizon+(playerY-horizon)*p,p,half,scale:Math.max(.035,raw)};
}
function coverImage(img,x,y,w,h){if(!img.complete||!img.naturalWidth)return false;const s=Math.max(w/img.naturalWidth,h/img.naturalHeight);const iw=img.naturalWidth*s,ih=img.naturalHeight*s;ctx.drawImage(img,x+(w-iw)/2,y+(h-ih)/2,iw,ih);return true}
function drawCity(){
  const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#141a3e');g.addColorStop(.5,'#171937');g.addColorStop(1,'#090e22');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  if(!coverImage(city,0,0,W,H)){
    for(let i=0;i<21;i++){const side=i%2===0?1:-1,x=W/2+side*(64+i*W/30),height=H*(.24+(i*17%13)/30),bw=W*.052+24;ctx.fillStyle=i%3?'#151a35':'#202747';ctx.fillRect(x-bw/2,horizon-height,bw,height);for(let j=0;j<Math.floor(height/18);j++){ctx.fillStyle=j%3?'#34b6eb75':'#f040b5a0';ctx.fillRect(x-bw*.28,horizon-height+12+18*j,bw*.16,4);ctx.fillRect(x+bw*.11,horizon-height+12+18*j,bw*.16,4)}}
  }
  const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,'rgba(3,7,24,.08)');sky.addColorStop(.44,'rgba(10,10,35,0)');sky.addColorStop(1,'rgba(3,5,17,.19)');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
}
function drawRoad(distance){
  const top=project(FAR),bottom=project(-66);
  // Translucent three-lane game corridor placed on the city boulevard.
  const road=ctx.createLinearGradient(0,horizon,0,H);road.addColorStop(0,'rgba(13,21,39,.08)');road.addColorStop(.5,'rgba(9,17,38,.44)');road.addColorStop(1,'rgba(7,13,28,.69)');
  polygon([[cx-top.half,horizon],[cx+top.half,horizon],[cx+bottom.half,bottom.y],[cx-bottom.half,bottom.y]],road);
  for(let l=0;l<3;l++){
    const a=project(0,l),b=project(FAR,l);
    const laneGrad=ctx.createLinearGradient(0,horizon,0,H);laneGrad.addColorStop(0,'#49fff900');laneGrad.addColorStop(1,l===race.lane&&race.mode!=='ready'?'#44ffe50f':'#1d6dba0a');
    const left=l-1-.5,right=l-1+.5;
    polygon([[cx+top.half*left*2/3,horizon],[cx+top.half*right*2/3,horizon],[cx+bottom.half*right*2/3,bottom.y],[cx+bottom.half*left*2/3,bottom.y]],laneGrad);
    if(l===race.lane&&race.mode==='running'){
      // A subtle cyan track indicator beneath the runner, not an automatic safe-lane hint.
      const grad=ctx.createRadialGradient(a.x,playerY,0,a.x,playerY,Math.max(18,a.half/3));grad.addColorStop(0,'#36f4db2c');grad.addColorStop(1,'#36f4db00');ellipse(a.x,playerY,a.half*.35,10,grad);
    }
  }
  for(const edge of [-1,1]){
    line(cx+top.half*edge,horizon,cx+bottom.half*edge,bottom.y,'#f44da38d',1.6,7);
    line(cx+top.half*edge,horizon,cx+bottom.half*edge,bottom.y,'#ffb1d4ad',.55);
  }
  // Perspective-correct lane dashes stream towards the runner.
  const spacing=110,offset=((distance%spacing)+spacing)%spacing;
  for(let z=FAR-offset;z>-67;z-=spacing){
    const front=Math.max(-66,z-32),p1=project(z),p2=project(front);
    if(p1.p<0)continue;
    for(const s of [-1,1]){
      const x1=cx+s*p1.half/3,x2=cx+s*p2.half/3;
      line(x1,p1.y,x2,p2.y,'rgba(78,233,250,.45)',Math.max(.55,p2.scale*2.6),p2.scale*5);
    }
    if(z>FAR-40)continue;
    // Moving roadside reflectors, alternating electric pink / blue.
    const y=p2.y,size=Math.max(1,p2.scale*7),width=Math.max(1,p2.scale*2.4);
    for(const s of [-1,1]){
      const x=cx+s*p2.half;
      line(x,y-size,x,y,s<0?'#ff67bb':'#61e9ff',width,5*p2.scale);
      line(x-s*size*2,y,x,y,s<0?'#ed57aa88':'#5accee88',1.3);
    }
  }
  // Transverse reflective paving seams visually indicate forward progress.
  for(let z=FAR-(distance%180);z>-60;z-=180){const p=project(z);line(cx-p.half,p.y,cx+p.half,p.y,'#7096c01c',Math.max(.3,p.scale))}
}
function shadow(x,y,w,h,col){ctx.save();ctx.shadowBlur=11;ctx.shadowColor=col;ellipse(x,y,w*.57,h*.12,col+'36');ctx.restore()}
function drawObstacle(z,lane,kind){
  const p=project(z,lane);if(p.p<0||p.y>H+60)return;
  const laneW=p.half*2/3;
  const w=Math.max(4,laneW*.73),h=Math.max(5,Math.min(H*.115,W*.17)*p.scale),d=h*.23,x=p.x,y=p.y;
  ctx.save();
  shadow(x,y,w,h,'#fc346b');
  polygon([[x-w/2,y-h],[x+w/2,y-h],[x+w/2+d,y-h-d],[x-w/2+d,y-h-d]],'#4a2344','#e66f8a',Math.max(.5,p.scale));
  polygon([[x+w/2,y-h],[x+w/2+d,y-h-d],[x+w/2+d,y-d],[x+w/2,y]],'#24182f','#b0446b',Math.max(.5,p.scale));
  const grad=ctx.createLinearGradient(0,y-h,0,y);grad.addColorStop(0,kind==='crate'?'#26324c':'#391d34');grad.addColorStop(1,'#12172a');
  polygon([[x-w/2,y-h],[x+w/2,y-h],[x+w/2,y],[x-w/2,y]],grad,'#ff657f',Math.max(.7,p.scale*1.8));
  line(x-w*.49,y-h,x+w*.49,y-h,'#ff7c89',Math.max(.6,p.scale*2.5),10*p.scale);
  line(x-w*.49,y-1,x+w*.49,y-1,'#ff3d79',Math.max(.5,p.scale*1.5),7*p.scale);
  if(kind==='barrier'){
    const top=y-h*.72,bot=y-h*.3;
    ctx.save();ctx.beginPath();ctx.rect(x-w*.42,top,w*.84,bot-top);ctx.clip();
    ctx.fillStyle='#b13d57';ctx.fillRect(x-w*.42,top,w*.84,bot-top);
    for(let i=-2;i<7;i++){let xx=x-w*.5+i*w*.25;polygon([[xx,bot],[xx+w*.14,bot],[xx+w*.34,top],[xx+w*.20,top]],'#ffb260')}
    ctx.restore();
  }else{
    ctx.strokeStyle='#ee638a';ctx.lineWidth=Math.max(.4,p.scale*.9);ctx.strokeRect(x-w*.36,y-h*.79,w*.72,h*.56);
    line(x-w*.36,y-h*.79,x+w*.36,y-h*.23,'#bd5379',Math.max(.4,p.scale*1.5));
    line(x-w*.36,y-h*.23,x+w*.36,y-h*.79,'#bd5379',Math.max(.4,p.scale*1.5));
  }
  for(const side of [-1,1]){
    ctx.shadowColor='#ff375b';ctx.shadowBlur=10*p.scale;ellipse(x+side*w*.41,y-h*.13,Math.max(1,p.scale*3),Math.max(1,p.scale*2),'#ffc4ac');ctx.shadowBlur=0;
  }
  ctx.restore();
}
function drawCoin(z,lane,t){
  const p=project(z,lane);if(p.p<0||p.y>H+20)return;
  const r=Math.max(2,Math.min(34,H*.04)*p.scale),x=p.x,y=p.y-r*1.3,spin=.48+.52*Math.abs(Math.cos(t*3.5-z*.002)),rx=r*spin;
  ctx.save();ctx.shadowColor='#ffc357';ctx.shadowBlur=r*.7;polygon([[x,y-r],[x+rx,y],[x,y+r],[x-rx,y]],'#d78522','#ffe0a0',Math.max(.7,p.scale*2));
  ctx.shadowBlur=0;polygon([[x,y-r*.62],[x+rx*.62,y],[x,y+r*.62],[x-rx*.62,y]],'#ffcf6a','#fff4c3',Math.max(.4,p.scale*.7));
  line(x,y-r*.53,x,y+r*.53,'#ffd28e',Math.max(.45,p.scale));ctx.restore();
  ellipse(x,p.y,r*.78,r*.21,'#e6ae4440');
}
function drawRunner(t){
  const p=project(0,race.position),h=Math.min(H*.245,W*.39,240),active=race.mode==='running';
  const bob=active&&!reduced?Math.abs(Math.sin(t*15*(race.speed.units/170)))*h*.065:0;
  const movement=race.lane-race.position,tilt=reduced?0:Math.max(-.10,Math.min(.10,movement*.15))+(active?Math.sin(t*13)*.012:0);
  if(race.flash>0){ctx.save();ctx.globalAlpha=race.flash*2.4;const aura=ctx.createRadialGradient(p.x,p.y-h*.42,0,p.x,p.y-h*.42,h*.65);aura.addColorStop(0,'#ffe48955');aura.addColorStop(1,'#ffd18b00');ellipse(p.x,p.y-h*.42,h*.63,h*.65,aura);ctx.restore()}
  const gl=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,h*.5);gl.addColorStop(0,'#31f0e04b');gl.addColorStop(1,'#30eee000');ellipse(p.x,p.y,h*.47,h*.1,gl);ellipse(p.x,p.y+3,h*.26,h*.065,'#0306169a');
  ctx.save();ctx.translate(p.x,p.y-bob);ctx.rotate(tilt);
  if(runner.complete&&runner.naturalWidth){
    // The source sprite is isolated on alpha. A soft bob, sway and alternating lean sell the run cycle.
    const stretch=active&&!reduced?1+Math.sin(t*15)*.023:1;
    ctx.scale(1/stretch,stretch);
    if(active&&!reduced&&Math.sin(t*7.5)<0)ctx.scale(-1,1);
    ctx.shadowColor='#28dbdf4d';ctx.shadowBlur=10;
    const iw=h*runner.naturalWidth/runner.naturalHeight;ctx.drawImage(runner,-iw/2,-h,iw,h);
  }else{
    ellipse(0,-h*.72,h*.16,h*.17,'#e9be9a');ellipse(0,-h*.84,h*.17,h*.07,'#111827');
    polygon([[-h*.16,-h*.54],[h*.16,-h*.54],[h*.12,-h*.17],[-h*.12,-h*.17]],'#143650','#52eadc',2);line(-h*.05,-h*.2,-h*.1,0,'#34465e',h*.08);line(h*.05,-h*.2,h*.14,0,'#34465e',h*.08);
  }
  ctx.restore();
}
function drawStreaks(t,distance){
  if(reduced||race.mode!=='running')return;
  ctx.save();ctx.globalAlpha=.7;
  const count=race.level>=3?36:18;
  for(let i=0;i<count;i++){
    const phase=((i*0.193+t*(.33+race.level*.08))%1),side=i%2===0?-1:1;
    const p=project(FAR*(1-phase));const x=cx+side*p.half*(1.2+((i*13)%13)/13);const y=p.y;
    const len=5+phase*phase*(race.level>=3?37:20);
    line(x,y,x+side*len*.38,y+len,i%3===0?'#ff4eaa77':'#6ee8ff66',Math.max(.4,phase*1.3));
  }
  ctx.restore();
}
function render(t){
  geometry();drawCity();
  const running=race.mode==='running';
  const roadDistance=race.distance+(race.mode==='ready'?idle*35:0);
  drawRoad(roadDistance);
  if(race.mode!=='ready'){
    const rows=race.rows.slice().sort((a,b)=>b.at-a.at);
    for(const r of rows){
      const z=r.at-race.distance;if(z>FAR||z<-66)continue;
      for(const lane of r.blocked)drawObstacle(z,lane,r.kind);
      if(!r.checked)drawCoin(z,r.safe,t);
    }
    drawStreaks(t,race.distance);
    drawRunner(t);
  }else{
    for(const r of race.rows){const z=r.at;if(z>FAR)continue;for(const lane of r.blocked)drawObstacle(z,lane,r.kind);drawCoin(z,r.safe,t)}
  }
}
let hUpdate=0;
function frame(ts){
  const dt=Math.min(.075,Math.max(0,(ts-last)/1000));last=ts;now=ts;
  if(race.mode==='ready')idle+=dt;
  if(race.mode==='running')race.step(dt);
  if(race.mode!==prevMode){if(race.mode==='won'||race.mode==='lost')result();prevMode=race.mode;updateHUD()}
  hUpdate+=dt;if(hUpdate>.06){updateHUD();hUpdate=0}
  if(noticeTime&&ts>noticeTime){$('velocityNote').classList.remove('show');noticeTime=0}
  render(race.mode==='running'?race.elapsed:race.mode==='ready'?idle:race.elapsed);
  requestAnimationFrame(frame);
}
updateHUD();requestAnimationFrame(frame);
