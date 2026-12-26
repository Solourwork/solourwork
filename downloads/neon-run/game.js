import {Race,FAR,DIFFICULTIES,CHALLENGES,OBSTACLES,ITEMS,stageTarget,progressKey,normalizeSettings} from './engine.js?v=45';
import {SKINS,WORLDS,PROFILE_KEY,initProfiles,recordRun,ranking,skinFor,worldFor} from './profiles.js?v=45';
import {createPlayerUI} from './player-ui.js?v=45';
import {GameAudio} from './audio.js?v=3';
const sound=new GameAudio();
const $=id=>document.getElementById(id);
let storage;
try{storage=window.localStorage}catch{storage=null}
const data=initProfiles(storage);
const saveProfiles=()=>{try{storage.setItem(PROFILE_KEY,JSON.stringify(data));return true}catch{return false}};
const active=()=>data.profiles.find(p=>p.id===data.active)||data.profiles[0];
let selected=normalizeSettings(active().settings);
const unlocked=s=>Math.max(1,Math.floor(Number(active().progress[progressKey(s)]))||1);
selected.stage=Math.min(selected.stage,unlocked(selected));
const canvas=$('scene'),ctx=canvas.getContext('2d',{alpha:false}),race=new Race(Math.random,selected);
const images={};
function preload(name){if(images[name])return images[name];const img=new Image();images[name]=img;img.src='./'+name;return img}
for(const x of [...SKINS,...WORLDS])preload(x.img);
for(const n of ['books.webp','shelf.webp','eraser.webp','case.webp','ruler.webp'])preload(n);
let runner=preload(skinFor(active().skin).img),city=preload(worldFor(selected.stage).img);
const bounds={};
for(const kind of OBSTACLES){
  const img=images[kind.id+'.webp'];
  const collectBounds=()=>{
    try{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0);const a=x.getImageData(0,0,c.width,c.height).data;
      let l=c.width,r=0,t=c.height,b=0;for(let y=0;y<c.height;y++)for(let i=0;i<c.width;i++)if(a[(y*c.width+i)*4+3]>32){l=Math.min(l,i);r=Math.max(r,i);t=Math.min(t,y);b=Math.max(b,y)}
      if(r>l&&b>t)bounds[kind.id]=[l,t,r-l+1,b-t+1];
    }catch{}
  };
  if(img.complete&&img.naturalWidth)collectBounds();else img.addEventListener('load',collectBounds,{once:true});
}
function applyPlayer(){
  const p=active(),skin=skinFor(p.skin);runner=preload(skin.img);
  $('menuHero').src='./'+skin.img;$('activeAvatar').src='./'+skin.img;
  $('activeName').textContent=p.name;$('walletLabel').textContent=p.wallet.toLocaleString('zh-CN')+' 分';
}
function applyWorld(stage){
  const world=worldFor(stage);city=preload(world.img);$('stageScene').textContent=world.name;
  $('scenePreview').src='./'+world.img;$('scenePreview').alt=world.name+' 场景预览';
}
let lastPickup=0,flashTimeout=0;
let W=1,H=1,DPR=1,now=0,last=performance.now(),idle=0,prevMode=race.mode,noticeTime=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const overlayNames=['intro','result','paused','center'];
function visible(name){for(const id of overlayNames)$(id).classList.toggle('hidden',id!==name)}
function timeFormat(t){const s=Math.max(0,Math.floor(t));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
function targetLabel(s){return s.challenge==='time'?(stageTarget(s.challenge,s.stage)/60)+' 分钟':stageTarget(s.challenge,s.stage).toLocaleString('zh-CN')+' 分'}
function syncBest(){const s=race.settings,v=Number(active().records[progressKey(s)])||0;$('bestLabel').textContent=s.challenge==='time'?'最佳生存':'最高积分';$('best').textContent=s.challenge==='time'?timeFormat(v):Math.round(v).toLocaleString('zh-CN')}
function saveSelection(){const p=active();if(Object.keys(selected).some(k=>p.settings[k]!==selected[k])){p.settings={...selected};p.updated=Date.now()}saveProfiles()}
function menuSync(reset=true){
  const max=unlocked(selected);
  selected.stage=Math.max(1,Math.min(max,selected.stage));
  if(reset)race.reset(selected);applyPlayer();applyWorld(selected.stage);
  const d=DIFFICULTIES[selected.difficulty];
  document.querySelectorAll('[data-difficulty]').forEach(btn=>{const on=btn.dataset.difficulty===selected.difficulty;btn.classList.toggle('selected',on);btn.setAttribute('aria-pressed',String(on))});
  document.querySelectorAll('[data-challenge]').forEach(btn=>{const on=btn.dataset.challenge===selected.challenge;btn.classList.toggle('selected',on);btn.setAttribute('aria-pressed',String(on))});
  $('difficultyDesc').textContent=d.name+' · '+d.density;
  $('difficultyDesc').style.color=d.color;
  $('unlockedLabel').textContent='已解锁第 '+max+' 关';
  $('stageTitle').textContent='第 '+selected.stage+' 关 · '+targetLabel(selected);
  $('prevStage').disabled=selected.stage<=1;$('nextStageSelect').disabled=selected.stage>=max;
  $('objective').textContent=selected.challenge==='time'?'变道、跳跃或使用道具，坚持 '+targetLabel(selected)+' 即可过关。':'每个障碍 +10 分，芯片 +20 分，达到 '+targetLabel(selected)+' 过关。';
  $('startLabel').textContent='开始第 '+selected.stage+' 关';
  saveSelection();syncBest();updateHUD();
}
function chooseSettings(changes){
  if(race.mode!=='ready')return;
  selected=normalizeSettings({...selected,...changes});selected.stage=unlocked(selected);menuSync();
}
document.querySelectorAll('[data-difficulty]').forEach(b=>b.addEventListener('click',()=>chooseSettings({difficulty:b.dataset.difficulty})));
document.querySelectorAll('[data-challenge]').forEach(b=>b.addEventListener('click',()=>chooseSettings({challenge:b.dataset.challenge})));
$('prevStage').addEventListener('click',()=>{if(race.mode==='ready'&&selected.stage>1){selected.stage--;menuSync()}});
$('nextStageSelect').addEventListener('click',()=>{if(race.mode==='ready'&&selected.stage<unlocked(selected)){selected.stage++;menuSync()}});
function resize(){DPR=Math.min(2,devicePixelRatio||1);W=canvas.clientWidth;H=canvas.clientHeight;canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);ctx.setTransform(DPR,0,0,DPR,0,0)}
window.addEventListener('resize',resize);resize();
function start(){
  if(playerUI.isOpen())return;
  selected.stage=Math.min(unlocked(selected),selected.stage);saveSelection();
  race.start(selected);lastPickup=0;applyPlayer();applyWorld(selected.stage);sound.start(race.level,race.speed.km);prevMode='running';visible(null);
  $('vignette').classList.remove('hit');$('status').textContent='第 '+selected.stage+' 关，目标 '+targetLabel(selected)+'。';
  $('game').focus({preventScroll:true});note('第 '+selected.stage+' 关 · '+worldFor(selected.stage).name);syncBest();updateHUD()
}
function advance(){
  if(race.mode!=='won')return;
  selected=normalizeSettings({...race.settings,stage:race.settings.stage+1});
  selected.stage=Math.min(unlocked(selected),selected.stage);start();
}
function home(){
  sound.home();if(race.mode==='won')selected=normalizeSettings({...race.settings,stage:Math.min(unlocked(race.settings),race.settings.stage+1)});
  prevMode='ready';visible('intro');$('vignette').classList.remove('hit');menuSync();$('startBtn').focus({preventScroll:true})
}
function pause(){if(race.mode==='running'){race.pause();sound.pause();prevMode='paused';visible('paused');$('status').textContent='暂停';$('resumeBtn').focus({preventScroll:true})}else if(race.mode==='paused'){race.resume();sound.resume();prevMode='running';visible(null);$('game').focus({preventScroll:true});$('status').textContent='继续挑战'}updateHUD()}
function result(){
  sound.finish(race.mode);
  const s=race.settings,p=active(),earned=recordRun(p,race),saved=saveProfiles();syncBest();
  const win=race.mode==='won',card=$('result').querySelector('.result-card'),next={...s,stage:s.stage+1};
  $('walletReward').textContent='本局获得 +'+earned.toLocaleString('zh-CN')+' 钱包积分'+(win?'（含通关奖励 50）':'')+' · 余额 '+p.wallet.toLocaleString('zh-CN')+(saved?'':' · 未能持久保存，请导出档案');
  const ranks=ranking(data.profiles,s.difficulty,s.challenge),position=ranks.findIndex(x=>x.id===p.id);
  const mine=ranks[position],rank=mine?ranks.findIndex(x=>x.cleared===mine.cleared&&x.best===mine.best)+1:null;
  $('resultRankBtn').textContent=rank?'本机排名 第 '+rank+' 名 · 查看排行榜':'查看本机排行榜';
  card.classList.toggle('win',win);card.classList.toggle('lose',!win);
  $('resultSymbol').textContent=win?'✓':'!';
  $('resultEyebrow').textContent=DIFFICULTIES[s.difficulty].name+' · '+CHALLENGES[s.challenge]+' · 第 '+s.stage+' 关';
  $('resultTitle').textContent=win?'第 '+s.stage+' 关通过！':(race.reason||'撞上障碍')+'了';
  $('resultMessage').textContent=win?(race.isTime?'你成功坚持了 '+targetLabel(s)+'！':'你达到了 '+targetLabel(s)+' 的知识积分目标！'):'目标 '+targetLabel(s)+'。变道、跳跃或及时使用道具，再试一次。';
  $('resultTime').textContent=race.elapsed>=60?timeFormat(race.elapsed):race.elapsed.toFixed(1)+'s';
  $('resultDistance').textContent=Math.round(race.distance*.1)+'m';$('resultCoins').textContent=race.score.toLocaleString('zh-CN');
  $('nextGoal').classList.toggle('hidden',!win);$('nextGoal').textContent='下一关 · '+targetLabel(next);
  $('nextBtn').classList.toggle('hidden',!win);$('nextBtn').textContent='进入第 '+next.stage+' 关';
  $('retryBtn').className=win?'secondary':'primary';$('retryBtn').textContent=win?'再挑战本关':'重试本关';
  if(!win)$('vignette').classList.add('hit');
  visible('result');$('status').textContent=win?'第 '+s.stage+' 关通过！下一关已解锁。':'挑战失败，'+(race.reason||'撞上障碍')+'。';
  (win?$('nextBtn'):$('retryBtn')).focus({preventScroll:true});
}
function note(message){$('velocityNote').textContent=message;$('velocityNote').classList.add('show');noticeTime=now+1300}
function action(a){
  if(a==='pause'){pause();return}
  if(a==='mute'){toggleSound();return}
  if(race.mode!=='running')return;
  if(a==='left'||a==='right'){race.move(a==='left'?-1:1)}
  if(a==='jump')race.jump();
  if(a==='ruler'||a==='bomb'){
    const result=race.useItem(a);
    if(result.ok){
      note(ITEMS[a].name+' · 清除 '+result.count+' 个障碍 +'+result.count*10+' 分');
      const f=$('itemFlash');f.className='item-flash '+a;clearTimeout(flashTimeout);flashTimeout=setTimeout(()=>f.className='item-flash',280);
    }else if(race.inventory[a]>0)note('前方没有可清除的障碍');
  }
  updateHUD();
}
function syncSound(){const btn=$('soundBtn');btn.classList.toggle('muted',sound.muted);btn.setAttribute('aria-pressed',String(sound.muted));btn.setAttribute('aria-label',sound.muted?'打开声音':'关闭声音');btn.title=(sound.muted?'打开声音':'关闭声音')+' / M';$('soundLabel').textContent=sound.muted?'声音已关':'声音已开'}
function toggleSound(){sound.setMuted(!sound.muted);syncSound()}
syncSound();
$('soundBtn').addEventListener('click',toggleSound);
const mapping={KeyM:'mute',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'jump',KeyP:'pause',Escape:'pause',KeyA:'left',KeyD:'right',KeyW:'jump',KeyQ:'ruler',KeyE:'bomb'};
window.addEventListener('keydown',e=>{
  if(playerUI.isOpen()){if(e.code==='Escape'){e.preventDefault();playerUI.close()}return}
  if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return;
  if(e.code==='ArrowDown'&&race.mode==='running'){e.preventDefault();return}
  const a=mapping[e.code];
  if(a){e.preventDefault();if(e.repeat)return;action(a);document.querySelectorAll('[data-action="'+a+'"]').forEach(b=>b.classList.add('pressed'))}
  if(e.code==='Space'){
    if(e.target instanceof HTMLButtonElement&&!e.target.matches('#startBtn,#nextBtn,#retryBtn,#resumeBtn'))return;
    e.preventDefault();if(e.repeat)return;
    if(race.mode==='won'){if(e.target?.id==='retryBtn')start();else advance()}
    else if(race.mode==='ready'||race.mode==='lost')start();else if(race.mode==='paused')pause();
  }
});
window.addEventListener('keyup',e=>{const a=mapping[e.code];if(a)document.querySelectorAll('[data-action="'+a+'"]').forEach(b=>b.classList.remove('pressed'))});
document.querySelectorAll('[data-action]').forEach(b=>b.addEventListener('click',()=>action(b.dataset.action)));
$('startBtn').addEventListener('click',start);$('nextBtn').addEventListener('click',advance);$('retryBtn').addEventListener('click',start);$('restartBtn').addEventListener('click',start);$('homeBtn').addEventListener('click',home);$('pauseHomeBtn').addEventListener('click',home);$('resumeBtn').addEventListener('click',pause);$('pauseBtn').addEventListener('click',pause);
window.addEventListener('blur',()=>{if(race.mode==='running')pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&race.mode==='running')pause()});
let touchX=0,touchY=0;
canvas.addEventListener('pointerdown',e=>{touchX=e.clientX;touchY=e.clientY;canvas.setPointerCapture?.(e.pointerId)});
canvas.addEventListener('pointerup',e=>{const x=e.clientX-touchX,y=e.clientY-touchY;if(Math.abs(x)>35&&Math.abs(x)>Math.abs(y))action(x<0?'left':'right');else if(y<-35)action('jump')});
canvas.style.touchAction='none';
function updateHUD(){
  const s=race.settings,timer=$('timer'),remaining=race.isTime?Math.max(0,race.duration-race.elapsed):0;
  if(race.isTime){
    const tenths=Math.max(0,Math.ceil(remaining*10-1e-8)),whole=Math.floor(tenths/10),fraction=tenths%10;
    timer.innerHTML=timeFormat(whole)+'<span>.'+fraction+'</span>';
    $('timerBar').style.width=(100*(1-race.progress))+'%';
  }else{
    timer.innerHTML=race.score.toLocaleString('zh-CN')+'<span>/ '+race.target.toLocaleString('zh-CN')+'</span>';
    $('timerBar').style.width=(race.progress*100)+'%';
  }
  timer.classList.toggle('score-timer',!race.isTime);
  timer.classList.toggle('critical',race.isTime&&remaining<=10&&race.mode==='running');
  $('hudMode').textContent=race.isTime?'限时挑战':'积分挑战';$('hudStage').textContent='第 '+s.stage+' 关';
  $('hudGoal').textContent=race.isTime?'目标 '+targetLabel(s):'已用时 '+timeFormat(race.elapsed);
  $('zoneText').textContent=race.difficulty.name+' · '+worldFor(s.stage).name;$('zoneText').style.color=race.difficulty.color;
  $('speed').textContent=race.speed.km;$('distance').textContent=Math.round(race.distance*.1);$('coins').textContent=race.score.toLocaleString('zh-CN');
  [...$('speedBars').children].forEach((b,i)=>b.classList.toggle('on',i<=race.level));
  [...document.querySelector('.lane-hud').children].forEach((b,i)=>b.classList.toggle('active',i===race.lane));
  $('pauseBtn').disabled=race.mode!=='running'&&race.mode!=='paused';
  for(const item of Object.keys(ITEMS)){
    $(item+'Count').textContent=race.inventory[item];$(item+'Btn').disabled=race.mode!=='running'||race.inventory[item]===0;
  }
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
function runnerHeight(){return Math.min(H*.245,W*.39,240)}
function drawObstacle(z,lane,kind){
  const p=project(z,lane);if(p.p<0||p.y>H+60)return;
  const obstacle=OBSTACLES[kind]||OBSTACLES[0],sprite=images[obstacle.id+'.webp'];
  const laneW=p.half*2/3,x=p.x,y=p.y;
  const maxW=Math.max(4,laneW*.82),maxH=Math.max(6,Math.min(H*.19,W*.24,runnerHeight()*.62)*p.scale);
  ctx.save();
  if(sprite?.complete&&sprite.naturalWidth){
    const [sx,sy,sw,sh]=bounds[obstacle.id]??[0,0,sprite.naturalWidth,sprite.naturalHeight];
    const scale=Math.min(maxW/sw,maxH/sh),w=sw*scale,h=sh*scale;
    shadow(x,y,w,h,'#d44991');
    ctx.translate(x,y);if((kind+lane)%2)ctx.scale(-1,1);
    ctx.shadowColor='#f64b9566';ctx.shadowBlur=Math.min(11,p.scale*8);
    ctx.drawImage(sprite,sx,sy,sw,sh,-w/2,-h,w,h);
  }else{
    // Readable perspective book stacks if the sprite is still loading.
    const w=maxW,h=maxH*.75,d=h*.10;
    shadow(x,y,w,h,'#d44991');
    const colors=['#793c8b','#d16e52','#1d8d9c','#a04771','#4e50a3'];
    for(let i=0;i<5;i++){
      const bw=w*(.99-i*.045),bh=h/5,xx=x+((i+kind)%2?1:-1)*w*.033,bottom=y-i*bh;
      const left=xx-bw/2,right=xx+bw/2,top=bottom-bh+1;
      polygon([[left,top],[right,top],[right+d,top-d],[left+d,top-d]],colors[(i+kind)%colors.length],'#e0a8cb',Math.max(.5,p.scale));
      polygon([[right,top],[right+d,top-d],[right+d,bottom-d],[right,bottom]],'#d4c1a5','#d7a7bd',Math.max(.5,p.scale));
      polygon([[left,top],[right,top],[right,bottom],[left,bottom]],colors[(i+kind)%colors.length],'#ff98b2',Math.max(.45,p.scale));
      line(left+bw*.12,top+bh*.39,right-bw*.10,top+bh*.39,'#f5dc9b',Math.max(.4,p.scale*.75));
      line(left,top,right,top,'#ff79bfa0',Math.max(.5,p.scale),p.scale*3);
    }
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
function drawPickup(z,lane,t,item){
  if(!item||item==='chip'){drawCoin(z,lane,t);return}
  const p=project(z,lane);if(p.p<0||p.y>H+20)return;
  const r=Math.max(4,Math.min(42,H*.047)*p.scale),x=p.x,y=p.y-r*1.6-Math.sin(t*4+z*.005)*r*.18;
  ctx.save();
  const halo=ctx.createRadialGradient(x,y,0,x,y,r*2.3);
  halo.addColorStop(0,item==='ruler'?'#ffe890bb':'#f95effbe');halo.addColorStop(1,'#00000000');ellipse(x,y,r*2.1,r*2.1,halo);
  if(item==='ruler'){
    const im=images['ruler.webp'];if(im?.complete&&im.naturalWidth){const h=r*2.1,w=h*im.naturalWidth/im.naturalHeight;ctx.drawImage(im,x-w/2,y-h/2,w,h)}
    else polygon([[x-r,y-r],[x-r,y+r],[x+r,y+r]],'#f6c64c','#fff9ce',2);
  }else{
    ctx.shadowColor='#ec71ff';ctx.shadowBlur=r;
    const g=ctx.createRadialGradient(x-r*.35,y-r*.36,r*.07,x,y,r*1.15);g.addColorStop(0,'#fffbc2');g.addColorStop(.2,'#ff8dee');g.addColorStop(.6,'#b43cf1');g.addColorStop(1,'#351157');ellipse(x,y,r,r,g);
    ctx.shadowBlur=0;ctx.strokeStyle='#f5cbff';ctx.lineWidth=Math.max(.8,r*.075);ctx.beginPath();ctx.ellipse(x,y,r*1.42,r*.5,t*.7,0,Math.PI*2);ctx.stroke();
    polygon([[x+r*.13,y-r*.67],[x-r*.34,y+r*.05],[x+.05*r,y+r*.1],[x-r*.1,y+r*.67],[x+r*.5,y-r*.12],[x+r*.07,y-r*.1]],'#fff2bb');
  }
  if(p.scale>.31){ctx.fillStyle='#f1f5ff';ctx.textAlign='center';ctx.font='800 '+Math.max(9,r*.52)+'px sans-serif';ctx.fillText(item==='ruler'?'教尺 · Q':'炸弹 · E',x,y-r*1.65)}
  ctx.restore();ellipse(x,p.y,r*.8,r*.16,item==='ruler'?'#f8bd574e':'#c75df34e');
}
function drawEffect(){
  if(!race.effect)return;
  const {item,start,points}=race.effect,age=race.elapsed-start;
  if(age>.65)return;
  const a=Math.max(0,1-age/.65),color=item==='ruler'?'#71fff5':'#ff90ff';
  ctx.save();ctx.globalAlpha=a;
  for(const point of points){
    const z=point.at-race.distance;if(z>FAR||z<-75)continue;
    const p=project(z,point.lane),r=Math.max(5,H*.058*p.scale)*(1+age*4),y=p.y-r*.45;
    ctx.strokeStyle=color;ctx.lineWidth=Math.max(1,r*.065);ctx.shadowColor=color;ctx.shadowBlur=12;ctx.beginPath();ctx.arc(p.x,y,r,0,Math.PI*2);ctx.stroke();
    for(let i=0;i<8;i++){let angle=i*Math.PI/4;line(p.x+Math.cos(angle)*r*.85,y+Math.sin(angle)*r*.85,p.x+Math.cos(angle)*r*1.55,y+Math.sin(angle)*r*1.55,color,Math.max(1,r*.045),7)}
  }
  ctx.restore();
}
function drawRunner(t){
  const p=project(0,race.position),h=runnerHeight(),active=race.mode==='running';
  const lift=race.jumpHeight*h*.98;
  const bob=active&&!reduced&&!race.jumping?Math.abs(Math.sin(t*15*(race.speed.units/170)))*h*.065:0;
  const movement=race.lane-race.position,tilt=reduced?0:Math.max(-.10,Math.min(.10,movement*.15))+(active?Math.sin(t*13)*.012:0);
  if(race.flash>0){ctx.save();ctx.globalAlpha=race.flash*2.4;const aura=ctx.createRadialGradient(p.x,p.y-h*.42,0,p.x,p.y-h*.42,h*.65);aura.addColorStop(0,'#ffe48955');aura.addColorStop(1,'#ffd18b00');ellipse(p.x,p.y-h*.42,h*.63,h*.65,aura);ctx.restore()}
  const gl=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,h*.5);gl.addColorStop(0,'#31f0e04b');gl.addColorStop(1,'#30eee000');ellipse(p.x,p.y,h*.47,h*.1,gl);ellipse(p.x,p.y+3,h*.26,h*.065,'#0306169a');
  if(lift>0){const beam=ctx.createLinearGradient(p.x,p.y-lift,p.x,p.y);beam.addColorStop(0,'#3cfedb70');beam.addColorStop(1,'#3cfedb00');ctx.fillStyle=beam;ctx.fillRect(p.x-h*.09,p.y-lift,h*.18,lift);ellipse(p.x,p.y,h*.22,h*.045,'#5cfff850')}
  ctx.save();ctx.translate(p.x,p.y-bob-lift);ctx.rotate(tilt);
  if(runner.complete&&runner.naturalWidth){
    // The source sprite is isolated on alpha. A soft bob, sway and alternating lean sell the run cycle.
    const stretch=race.jumping?1-.05*race.jumpHeight:active&&!reduced?1+Math.sin(t*15)*.023:1;
    ctx.scale(1/stretch,stretch);
    if(active&&!race.jumping&&!reduced&&Math.sin(t*7.5)<0)ctx.scale(-1,1);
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
  const count=18+race.level*6;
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
      for(const lane of r.blocked)drawObstacle(z,lane,r.kinds?.[lane]??0);
      if(!r.checked)drawPickup(z,r.safe,t,r.collectible);
    }
    drawStreaks(t,race.distance);
    drawEffect();drawRunner(t);
  }else{
    for(const r of race.rows){const z=r.at;if(z>FAR)continue;for(const lane of r.blocked)drawObstacle(z,lane,r.kinds?.[lane]??0);drawPickup(z,r.safe,t,r.collectible)}
  }
}
let hUpdate=0;
function frame(ts){
  const dt=Math.min(.075,Math.max(0,(ts-last)/1000));last=ts;now=ts;
  if(race.mode==='ready')idle+=dt;
  if(race.mode==='running'){
    const oldScore=race.score;race.step(dt);
    if(race.pickupCounter!==lastPickup){
      lastPickup=race.pickupCounter;const p=race.lastPickup;note(p.full?ITEMS[p.item].name+' 已满 · +10 分':'获得 '+ITEMS[p.item].name+' · '+ITEMS[p.item].key+' 使用');
    }else if(race.score>oldScore&&race.mode==='running')note('+'+(race.score-oldScore)+' 知识积分');
  }
  if(race.mode!==prevMode){if(race.mode==='won'||race.mode==='lost')result();prevMode=race.mode;updateHUD()}
  hUpdate+=dt;if(hUpdate>.06){updateHUD();hUpdate=0}
  if(noticeTime&&ts>noticeTime){$('velocityNote').classList.remove('show');noticeTime=0}
  render(race.mode==='running'?race.elapsed:race.mode==='ready'?idle:race.elapsed);
  requestAnimationFrame(frame);
}
const playerUI=createPlayerUI({data,save:saveProfiles,settings:()=>selected,onChanged:()=>{
  selected=normalizeSettings(active().settings);selected.stage=Math.min(selected.stage,unlocked(selected));menuSync();
},onClose:()=>{visible('intro');$('profileOpen').focus({preventScroll:true})}});
$('resultRankBtn').addEventListener('click',()=>{home();visible('center');playerUI.show('rank')});
for(const [button,panel] of [['profileOpen','profile'],['shopOpen','shop'],['rankOpen','rank']]){
  $(button).addEventListener('click',()=>{if(race.mode!=='ready')return;visible('center');playerUI.show(panel)});
}
menuSync(false);requestAnimationFrame(frame);
