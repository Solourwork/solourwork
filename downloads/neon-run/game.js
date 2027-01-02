import {Race,EMERGENCY_COST,DOUBLE_TAP_MS,FAR,BONUS_SECONDS,BONUS_CHIP,JUMP_DURATION,DIFFICULTIES,CHALLENGES,OBSTACLES,ITEMS,stageTarget,progressKey,normalizeSettings} from './engine.js?v=57';
import {SKINS,WORLDS,PROFILE_KEY,initProfiles,recordRun,ranking,skinFor,worldFor} from './profiles.js?v=57';
import {createPlayerUI} from './player-ui.js?v=571';
import {GameAudio,themeFor} from './audio.js?v=52';
import {createCloud} from './cloud.js?v=571';
const sound=new GameAudio();
const $=id=>document.getElementById(id);
let storage;
try{storage=window.localStorage}catch{storage=null}
const data=initProfiles(storage);
let cloud=null;
const persistLocal=()=>{try{storage.setItem(PROFILE_KEY,JSON.stringify(data));return true}catch{return false}};
const saveProfiles=()=>{const ok=persistLocal();cloud?.change();return ok};
const active=()=>data.profiles.find(p=>p.id===data.active)||data.profiles[0];
let selected=normalizeSettings(active().settings);
const unlocked=s=>Math.max(1,Math.floor(Number(active().progress[progressKey(s)]))||1);
selected.stage=Math.min(selected.stage,unlocked(selected));
const canvas=$('scene'),ctx=canvas.getContext('2d',{alpha:true}),race=new Race(Math.random,selected);
const images={};
function preload(name){if(images[name])return images[name];const img=new Image();images[name]=img;img.src='./'+name;return img}
for(const x of WORLDS)preload(x.img);
for(const n of ['books.webp','shelf.webp','eraser.webp','case.webp','ruler.webp'])preload(n);
let runner=preload(skinFor(active().skin).img);
let renderDirty=true;
const obstacleCache={};
for(const kind of OBSTACLES){
  const img=images[kind.id+'.webp'];
  const collectBounds=()=>{
    try{
      const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
      const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0);
      const a=x.getImageData(0,0,c.width,c.height).data;
      let l=c.width,r=0,t=c.height,b=0;
      for(let y=0;y<c.height;y++)for(let i=0;i<c.width;i++)if(a[(y*c.width+i)*4+3]>32){l=Math.min(l,i);r=Math.max(r,i);t=Math.min(t,y);b=Math.max(b,y)}
      const sw=r>l?r-l+1:c.width,sh=b>t?b-t+1:c.height,sx=r>l?l:0,sy=b>t?t:0;
      const stacked=kind.id==='eraser'||kind.id==='case',w=320,h=Math.max(1,Math.round(w*sh/sw));
      const baked=document.createElement('canvas');baked.width=Math.ceil(w*(stacked?1.18:1));baked.height=Math.ceil(h*(stacked?1.82:1));
      const bc=baked.getContext('2d');const cx=baked.width/2,cy=baked.height;
      if(stacked){
        for(let i=0;i<3;i++){const size=1-i*.065,dx=(i===1?.10:i===2?-.065:0)*w;bc.filter=i===1?'hue-rotate(35deg)':i===2?'hue-rotate(-28deg)':'none';bc.drawImage(img,sx,sy,sw,sh,cx-w*size/2+dx,cy-h*size-i*h*.43,w*size,h*size)}
      }else bc.drawImage(img,sx,sy,sw,sh,0,0,w,h);
      obstacleCache[kind.id]=baked;renderDirty=true;
    }catch{}
  };
  if(img.complete&&img.naturalWidth)collectBounds();else img.addEventListener('load',collectBounds,{once:true});
}
function applyPlayer(){
  const p=active(),skin=skinFor(p.skin);runner=preload(skin.img);
  $('menuHero').src='./'+skin.img;$('activeAvatar').src='./'+skin.img;
  $('activeName').textContent=p.name;$('cloudMainStatus').textContent=cloud?.isOnline()?'当前玩家 · 云端':'当前玩家 · 本机';$('walletLabel').textContent=p.wallet.toLocaleString('zh-CN')+' 分';
}
function applyWorld(stage){
  const world=worldFor(stage);sound.warmStage(stage);preload(world.img);$('cityBackdrop').style.backgroundImage='url("./'+world.img+'")';renderDirty=true;$('stageScene').textContent=world.name+' · ♫ '+themeFor(stage).name;
  $('scenePreview').src='./'+world.img;$('scenePreview').alt=world.name+' 场景预览';
}
let lastPickup=0,lastBonusEvent=0,flashTimeout=0;
let W=1,H=1,DPR=1,now=0,last=performance.now(),idle=0,prevMode=race.mode,noticeTime=0;
let quality=1,frameAvg=16.7,qualityStamp=0,accumulator=0,lastRenderedMode='',lastRenderTs=0;
const PHYSICS_STEP=1/120;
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
function resize(){
  W=Math.max(1,canvas.clientWidth);H=Math.max(1,canvas.clientHeight);
  const base=Math.min(1.5,devicePixelRatio||1,Math.sqrt(1850000/(W*H)));
  DPR=Math.max(.68,base*quality);const w=Math.round(W*DPR),h=Math.round(H*DPR);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  ctx.setTransform(DPR,0,0,DPR,0,0);renderDirty=true;
}
window.addEventListener('resize',resize);resize();
function start(){
  if(playerUI.isOpen())return;
  selected.stage=Math.min(unlocked(selected),selected.stage);saveSelection();
  race.start(selected);accumulator=0;last=performance.now();renderDirty=true;lastPickup=0;lastBonusEvent=0;applyPlayer();applyWorld(selected.stage);sound.start(race.level,race.speed.km,selected.stage);prevMode='running';visible(null);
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
function pause(){if(race.mode==='running'){race.pause();sound.pause();prevMode='paused';visible('paused');$('status').textContent='暂停';$('resumeBtn').focus({preventScroll:true})}else if(race.mode==='paused'){race.resume();accumulator=0;last=performance.now();sound.resume();prevMode='running';visible(null);$('game').focus({preventScroll:true});$('status').textContent='继续挑战'}updateHUD()}
function result(){
  sound.finish(race.mode);
  const s=race.settings,p=active(),earned=recordRun(p,race),saved=saveProfiles();syncBest();
  const win=race.mode==='won',card=$('result').querySelector('.result-card'),next={...s,stage:s.stage+1};
  $('walletReward').textContent='本局获得 +'+earned.toLocaleString('zh-CN')+' 钱包积分'+(win?'（含通关奖励 50）':'')+(race.emergencySpent?' · 大招支出 −'+race.emergencySpent.toLocaleString('zh-CN'):'')+' · 余额 '+p.wallet.toLocaleString('zh-CN')+(saved?'':' · 未能持久保存，请导出档案');
  $('resultRankBtn').textContent='查看云端排行榜';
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
  if(a==='jump'){if(race.inBonus)note('黑洞中仅可左右变道');else if(race.jump())renderDirty=true}
  if(a==='ruler'||a==='bomb'){
    if(race.inBonus){note('黑洞中无法使用道具');return}
    const result=a==='bomb'?race.pressBomb(active(),performance.now()):race.useItem('ruler');
    if(result.ok){
      const item=result.item||a;
      if(item==='emergency'){
        const saved=saveProfiles();
        if(cloud.isOnline())void cloud.sync();
        note('星核爆发 · −1,000 分 · 清除 '+result.count+' 个'+(saved?'':' · 本机保存失败'));
      }else note(ITEMS[item].name+' · 清除 '+result.count+' 个障碍 +'+result.count*10+' 分');
      const f=$('itemFlash');f.className='item-flash '+item;
      clearTimeout(flashTimeout);flashTimeout=setTimeout(()=>f.className='item-flash',item==='emergency'?650:280);
    }else if(result.reason==='funds')note('星核爆发需要 1,000 钱包积分 · 余额不足');
    else if(result.reason!=='armed')note('前方没有可清除的障碍');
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
const setText=(id,value)=>{const e=$(id),v=String(value);if(e.textContent!==v)e.textContent=v};
const setHTML=(id,value)=>{const e=$(id);if(e.innerHTML!==value)e.innerHTML=value};
function updateHUD(){
  const s=race.settings,timer=$('timer'),remaining=race.isTime?Math.max(0,race.duration-race.elapsed):0;
  if(race.isTime){
    const tenths=Math.max(0,Math.ceil(remaining*10-1e-8)),whole=Math.floor(tenths/10),fraction=tenths%10;
    setHTML('timer',timeFormat(whole)+'<span>.'+fraction+'</span>');
    $('timerBar').style.width=(100*(1-race.progress))+'%';
  }else{
    setHTML('timer',race.score.toLocaleString('zh-CN')+'<span>/ '+race.target.toLocaleString('zh-CN')+'</span>');
    $('timerBar').style.width=(race.progress*100)+'%';
  }
  timer.classList.toggle('score-timer',!race.isTime);
  timer.classList.toggle('critical',race.isTime&&remaining<=10&&race.mode==='running');
  setText('hudMode',race.isTime?'限时挑战':'积分挑战');setText('hudStage','第 '+s.stage+' 关');
  setText('hudGoal',race.isTime?'目标 '+targetLabel(s):'已用时 '+timeFormat(race.elapsed));
  setText('zoneText',race.difficulty.name+' · '+worldFor(s.stage).name);$('zoneText').style.color=race.difficulty.color;
  setText('speed',race.speed.km);setText('distance',Math.round(race.distance*.1));setText('coins',race.score.toLocaleString('zh-CN'));
  [...$('speedBars').children].forEach((b,i)=>b.classList.toggle('on',i<=race.level));
  [...document.querySelector('.lane-hud').children].forEach((b,i)=>b.classList.toggle('active',i===race.lane));
  $('pauseBtn').disabled=race.mode!=='running'&&race.mode!=='paused';
  $('rulerCount').textContent=race.inventory.ruler;
  const blocked=race.mode!=='running'||race.inBonus;
  $('rulerBtn').disabled=blocked||!race.inventory.ruler;
  const bomb=$('bombBtn'),empty=race.inventory.bomb===0,afford=active().wallet>=EMERGENCY_COST;
  const armed=empty&&afford&&!blocked&&race.bombTap!==null&&performance.now()-race.bombTap<=DOUBLE_TAP_MS;
  bomb.disabled=blocked;
  bomb.classList.toggle('ultimate',empty);
  bomb.classList.toggle('unfunded',empty&&!afford);
  bomb.classList.toggle('primed',armed);
  setText('bombKey',empty?'E ×2':'E');
  setText('bombTitle',!empty?'能量炸弹':armed?'再按一次':'星核爆发');
  setText('bombHint',!empty?'一键清屏':!afford?'积分不足':'双击清屏');
  setText('bombCount',empty?'−1,000':String(race.inventory.bomb));
  bomb.setAttribute('aria-label',!empty?'使用能量炸弹，按 E 清屏':armed?'再按一次 E 消耗一千钱包积分清屏':'星核爆发，双击 E 清屏，消耗一千钱包积分'+(afford?'':'，积分不足'));
  const bonus=race.inBonus;
  $('game').classList.toggle('bonus-active',bonus);
  $('bonusBanner').classList.toggle('hidden',!bonus||race.mode==='lost'||race.mode==='paused');
  if(bonus){
    const t=Math.ceil(race.bonusRemaining*10-1e-8);
    setHTML('timer',timeFormat(Math.floor(t/10))+'<span>.'+t%10+'</span>');
    timer.classList.remove('score-timer');timer.classList.toggle('critical',t<=30);
    $('timerBar').style.width=(100*race.bonusRemaining/BONUS_SECONDS)+'%';
    setText('hudMode','疯狂积分');setText('hudGoal','主关卡计时暂停 · 躲避红色炸弹');
    setText('zoneText',race.difficulty.name+' · 黑洞裂隙');$('zoneText').style.color='#e6b2ff';
    setText('bonusPoints','待结算 +'+race.bonus.points+' 分');
    setText('speed',Math.round(race.speed.km*1.18));
  }
}
function polygon(pts,fill,stroke=null,lw=1){ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke()}}
function line(x1,y1,x2,y2,c,width=1,glow=0){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=c;ctx.lineWidth=width;if(glow&&quality>.95&&glow>=6){ctx.shadowColor=c;ctx.shadowBlur=Math.min(glow,5)}ctx.stroke();ctx.shadowBlur=0}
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
function drawCity(){ctx.clearRect(0,0,W,H)}
function drawRoad(distance){
  const top=project(FAR),bottom=project(-66);
  // Translucent three-lane game corridor placed on the city boulevard.
  const road=ctx.createLinearGradient(0,horizon,0,H);road.addColorStop(0,'rgba(13,21,39,.08)');road.addColorStop(.5,'rgba(9,17,38,.44)');road.addColorStop(1,'rgba(7,13,28,.69)');
  polygon([[cx-top.half,horizon],[cx+top.half,horizon],[cx+bottom.half,bottom.y],[cx-bottom.half,bottom.y]],road);
  for(let l=0;l<3;l++){
    if(l!==race.lane||race.mode==='ready')continue;
    const a=project(0,l);
    const laneGrad=ctx.createLinearGradient(0,horizon,0,H);laneGrad.addColorStop(0,'#49fff900');laneGrad.addColorStop(1,l===race.lane&&race.mode!=='ready'?'#44ffe50f':'#1d6dba0a');
    const left=l-1-.5,right=l-1+.5;
    polygon([[cx+top.half*left*2/3,horizon],[cx+top.half*right*2/3,horizon],[cx+bottom.half*right*2/3,bottom.y],[cx+bottom.half*left*2/3,bottom.y]],laneGrad);
    if(l===race.lane&&race.mode==='running'){
      // A subtle cyan track indicator beneath the runner, not an automatic safe-lane hint.
      const grad=ctx.createRadialGradient(a.x,playerY,0,a.x,playerY,Math.max(18,a.half/3));grad.addColorStop(0,'#36f4db2c');grad.addColorStop(1,'#36f4db00');ellipse(a.x,playerY,a.half*.35,10,grad);
    }
  }
  for(const edge of [-1,1]){
    line(cx+top.half*edge,horizon,cx+bottom.half*edge,bottom.y,'#f44da38d',1.6,0);
    line(cx+top.half*edge,horizon,cx+bottom.half*edge,bottom.y,'#ffb1d4ad',.55);
  }
  // Perspective-correct lane dashes stream towards the runner.
  const spacing=quality<.84?150:120,offset=((distance%spacing)+spacing)%spacing;
  for(let z=FAR-offset;z>-67;z-=spacing){
    const front=Math.max(-66,z-32),p1=project(z),p2=project(front);
    if(p1.p<0)continue;
    for(const s of [-1,1]){
      const x1=cx+s*p1.half/3,x2=cx+s*p2.half/3;
      line(x1,p1.y,x2,p2.y,'rgba(78,233,250,.45)',Math.max(.55,p2.scale*2.6));
    }
    if(z>FAR-40)continue;
    // Moving roadside reflectors, alternating electric pink / blue.
    const y=p2.y,size=Math.max(1,p2.scale*7),width=Math.max(1,p2.scale*2.4);
    for(const s of [-1,1]){
      const x=cx+s*p2.half;
      line(x,y-size,x,y,s<0?'#ff67bb':'#61e9ff',width);
      line(x-s*size*2,y,x,y,s<0?'#ed57aa88':'#5accee88',1.3);
    }
  }
  // Transverse reflective paving seams visually indicate forward progress.
  for(let z=FAR-(distance%180);z>-60;z-=180){const p=project(z);line(cx-p.half,p.y,cx+p.half,p.y,'#7096c01c',Math.max(.3,p.scale))}
}
function shadow(x,y,w,h,col){ellipse(x,y,w*.57,Math.max(1,h*.09),col+'36')}
// Keep the runner at display resolution even when the road automatically scales down.
const actor=document.createElement('canvas'), actorCtx=actor.getContext('2d');
actor.id='runnerLayer';
actor.setAttribute('aria-hidden','true');
actor.style.cssText='position:absolute;left:0;top:0;z-index:1;pointer-events:none;will-change:transform';
actor.hidden=true;
canvas.nextElementSibling.after(actor);
let texture=null;
function runnerHeight(){
  // Average each skin's displayed height, including the narrower V5.5 width limit.
  const ratio=runner.naturalWidth?runner.naturalWidth/runner.naturalHeight:1;
  const compact=Math.min(H*.205,W*.31,192,Math.min(W*.155,110)/ratio);
  return (compact+Math.min(H*.245,W*.39,240))*.5;
}
function runnerTexture(img,h,ratio){
  const scale=Math.min(1,h*ratio*1.25/img.naturalHeight);
  const w=Math.round(img.naturalWidth*scale),height=Math.round(img.naturalHeight*scale);
  if(texture?.img===img&&texture.w===w&&texture.height===height)return texture.surface;
  const surface=document.createElement('canvas');
  surface.width=w;surface.height=height;
  const c=surface.getContext('2d',{willReadFrequently:true});
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  c.drawImage(img,0,0,w,height);
  // Once per skin/size, recover fine lines lost in downsampling. Leave alpha edges intact.
  try{
    const pixels=c.getImageData(0,0,w,height),out=pixels.data,src=out.slice(),stride=w*4;
    for(let y=1;y<height-1;y++)for(let x=1;x<w-1;x++){
      const i=y*stride+x*4;
      if(Math.min(src[i+3],src[i-1],src[i+7],src[i-stride+3],src[i+stride+3])<240)continue;
      for(let k=i;k<i+3;k++){
        const detail=src[k]-(src[k-4]+src[k+4]+src[k-stride]+src[k+stride])*.25;
        out[k]=src[k]+Math.max(-15,Math.min(15,detail*.55));
      }
    }
    c.putImageData(pixels,0,0);
  }catch{ /* A drawable source can still be used if pixel readback is disabled. */ }
  texture={img,w,height,surface};
  return surface;
}
function paintRunner(x,y,h,tilt,stretch,flip){
  const scale=Math.min(3,Math.max(1,window.devicePixelRatio||1));
  const w=h*runner.naturalWidth/runner.naturalHeight;
  const half=Math.ceil((w*.54+h*.13+2)*scale),top=Math.ceil((h*1.04+w*.07+2)*scale);
  const bottom=Math.ceil((w*.07+2)*scale);
  if(actor.width!==2*half||actor.height!==top+bottom){
    actor.width=2*half;actor.height=top+bottom;
    actor.style.width=actor.width/scale+'px';actor.style.height=actor.height/scale+'px';
  }
  const px=Math.round(x*scale)-half,py=Math.round(y*scale)-top;
  actor.style.transform='translate3d('+px/scale+'px,'+py/scale+'px,0)';
  if(actor.hidden)actor.hidden=false;
  const c=actorCtx;
  c.resetTransform();c.clearRect(0,0,actor.width,actor.height);
  c.setTransform(scale,0,0,scale,half,top);
  c.rotate(tilt);c.scale((flip?-1:1)/stretch,stretch);
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  c.drawImage(runnerTexture(runner,h,scale),-w/2,-h,w,h);
}
function obstacleReferenceHeight(){return Math.min(H*.245,W*.39,240)}
function drawObstacle(z,lane,kind){
  const p=project(z,lane);if(p.p<0||p.y>H+60)return;
  const obstacle=OBSTACLES[kind]||OBSTACLES[0],sprite=obstacleCache[obstacle.id];
  const laneW=p.half*2/3,x=p.x,y=p.y,heights=[.48,.57,.39,.41];
  const maxW=Math.max(4,laneW*.82),maxH=Math.max(6,Math.min(H*.19,W*.24,obstacleReferenceHeight()*(heights[kind]||.48))*p.scale);
  ctx.save();
  if(sprite){
    const scale=Math.min(maxW/sprite.width,maxH/sprite.height),w=sprite.width*scale,h=sprite.height*scale;
    shadow(x,y,w,h,'#d44991');ctx.translate(x,y);if((kind+lane)%2)ctx.scale(-1,1);
    ctx.drawImage(sprite,-w/2,-h,w,h);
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
  ctx.save();ctx.shadowColor='#ffc357';ctx.shadowBlur=z<200&&quality>.95?Math.min(7,r*.45):0;polygon([[x,y-r],[x+rx,y],[x,y+r],[x-rx,y]],'#d78522','#ffe0a0',Math.max(.7,p.scale*2));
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
function drawPortal(z,lane,t){
  const p=project(z,lane);if(p.p<0||p.y>H+20)return;
  const r=Math.max(5,Math.min(H*.105,p.half*.32)*p.scale*1.3),x=p.x,y=p.y-r*1.08;
  ctx.save();
  const glow=ctx.createRadialGradient(x,y,r*.2,x,y,r*1.5);glow.addColorStop(0,'#b784ff45');glow.addColorStop(.65,'#8f31f180');glow.addColorStop(1,'#6313ff00');ellipse(x,y,r*1.5,r*1.5,glow);
  ellipse(x,y,r*.72,r*.83,'#05020d');
  for(let i=0;i<5;i++){
    ctx.beginPath();ctx.ellipse(x,y,r*(.76+i*.11),r*(.83+i*.105),t*.65+i*.3,0,Math.PI*(1.22+i*.12));ctx.strokeStyle=['#edccff','#b778fb','#834bfa','#6435d5','#ff5de6'][i];ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=r*.3;ctx.lineWidth=Math.max(.7,r*.08);ctx.stroke();
  }
  ctx.shadowBlur=0;
  if(p.scale>.25){ctx.fillStyle='#ffe6ff';ctx.textAlign='center';ctx.font='800 '+Math.max(10,r*.34)+'px sans-serif';ctx.fillText('黑洞',x,y-r*1.25);ctx.font='700 '+Math.max(8,r*.22)+'px sans-serif';ctx.fillStyle='#dfa4ff';ctx.fillText('疯狂积分',x,y-r*.99)}
  ctx.restore();ellipse(x,p.y,r*.85,r*.16,'#ac5dff88');
}
function drawBonusBomb(z,lane,t){
  const p=project(z,lane);if(p.p<0||p.y>H+30)return;
  const r=Math.max(4,Math.min(H*.058,p.half*.27)*p.scale*1.25),x=p.x,y=p.y-r*1.13;
  ctx.save();const halo=ctx.createRadialGradient(x,y,r*.2,x,y,r*2);halo.addColorStop(0,'#ff446da0');halo.addColorStop(1,'#ff204000');ellipse(x,y,r*2,r*2,halo);
  const spikes=[];for(let i=0;i<24;i++){const a=i*Math.PI/12+t*.4,rr=r*(i%2?1:1.3);spikes.push([x+Math.cos(a)*rr,y+Math.sin(a)*rr])}
  polygon(spikes,'#761d40','#ff7892',Math.max(.6,r*.075));
  const g=ctx.createRadialGradient(x-r*.36,y-r*.35,r*.1,x,y,r);g.addColorStop(0,'#ffb1bd');g.addColorStop(.22,'#ff4963');g.addColorStop(.7,'#bc173c');g.addColorStop(1,'#390a22');ellipse(x,y,r*.92,r*.92,g);
  for(const k of [-1,1])line(x-r*.36,y+k*r*.36,x+r*.36,y-k*r*.36,'#fff5d5',Math.max(1,r*.16),r*.3);
  if(p.scale>.25){ctx.fillStyle='#ffe4e7';ctx.textAlign='center';ctx.font='900 '+Math.max(10,r*.37)+'px sans-serif';ctx.fillText('致命炸弹',x,y-r*1.55)}
  ctx.restore();ellipse(x,p.y,r*.95,r*.18,'#e83e5970');
}
function drawBonusSpace(t){
  ctx.fillStyle='#0b061c';ctx.fillRect(0,0,W,H);
  const g=ctx.createRadialGradient(cx,horizon,0,cx,horizon,Math.max(W,H)*.72);g.addColorStop(0,'#b771c4');g.addColorStop(.16,'#492274');g.addColorStop(.45,'#150c36');g.addColorStop(1,'#040311');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  for(let i=0;i<(quality<.85?30:48);i++){
    const a=i*2.39996+(reduced?0:t*.035),phase=(i*.117+(reduced?0:t*.35))%1;
    const rr=(phase*phase)*Math.max(W,H)*.85;
    const x=cx+Math.cos(a)*rr,y=horizon+Math.sin(a)*rr*.65;
    const inner=rr*(.82-phase*.08);
    line(cx+Math.cos(a)*inner,horizon+Math.sin(a)*inner*.65,x,y,i%3===0?'#ffbce0a8':'#9783ff9c',Math.max(.5,phase*2));
  }
  const ring=Math.min(W,H)*.13;
  for(let i=0;i<5;i++){const rr=ring*(.56+i*.30);ctx.beginPath();ctx.ellipse(cx,horizon,rr,rr*.54,0,0,Math.PI*2);ctx.strokeStyle='#d2a0ff'+(i%2?'50':'32');ctx.lineWidth=2;ctx.stroke()}
}
// Prismatic emergency burst: three lane lances, a segmented solar disc and flying shards.
function spark(x,y,r,color){
  const a=r*.21;polygon([[x,y-r],[x+a,y-a],[x+r*.74,y],[x+a,y+a],[x,y+r],[x-a,y+a],[x-r*.74,y],[x-a,y-a]],color);
}
function drawNova(origin,k,points){
  ctx.save();
  const ease=1-(1-k)**3,fade=(1-k)**1.4,unit=Math.min(W,H);
  const cx=origin.x,cy=origin.y-runnerHeight()*.46;
  ctx.globalCompositeOperation='lighter';
  ctx.globalAlpha=fade*(reduced?.28:.91);
  const r=unit*(.045+ease*(reduced?.24:.82));
  const halo=ctx.createRadialGradient(cx,cy,0,cx,cy,r);
  halo.addColorStop(0,'#fff5ac44');halo.addColorStop(.54,'#ff712615');halo.addColorStop(.91,'#fe932338');halo.addColorStop(1,'#ff713200');
  ellipse(cx,cy,r,r,halo);
  for(let j=0;j<3;j++){
    const radius=r*(1-j*.135);
    const n=j===0?1:12;
    ctx.lineWidth=(j?3:6)*fade+.65;
    ctx.strokeStyle=['#fff7ce','#ff922d','#73fff8'][j];
    for(let i=0;i<n;i++){
      const angle=i*2*Math.PI/n+ease*(j===1?1:-1);
      ctx.beginPath();ctx.arc(cx,cy,radius,angle,angle+(n===1?2*Math.PI:.39));ctx.stroke();
    }
  }
  if(!reduced){
    for(let l=0;l<3;l++){
      const foot=project(-58,l),head=project(FAR,l),half=unit*.053*fade;
      polygon([[foot.x-half,foot.y],[head.x,head.y],[foot.x+half,foot.y]],l===1?'#ffe09042':'#60ffe947');
      line(foot.x,foot.y,head.x,head.y,'#fff0a8',Math.max(.5,4*fade));
    }
    for(const point of points){
      if(point.at-race.distance < -90)continue;
      const p=project(point.at-race.distance,point.lane);
      const y=p.y-unit*.04*p.scale;
      line(cx,cy,p.x,y,'#ffae3f55',8*fade);line(cx,cy,p.x,y,'#fff9dd',1.8*fade);
      spark(p.x,y,unit*.058*fade,'#fff7b8');
    }
    const n=quality<.8?18:36;
    for(let i=0;i<n;i++){
      const a=i*2.39996,dx=Math.cos(a),dy=Math.sin(a),d=r*(.46+(i%7)*.135);
      const x=cx+dx*d,y=cy+dy*d,tail=unit*(.01+.095*fade);
      line(x,y,x-dx*tail,y-dy*tail,i%3?'#ffb34b':'#5cfff2',1.2+(i%4));
      if(i%3===0)spark(x,y,unit*.013*fade,'#fff9df');
    }
  }
  ctx.restore();
}
function drawMythicJump(p,h,lift,age,phase,landing,skin){
  const x=p.x,y=p.y-lift,cy=y-h*.48,fade=landing?Math.max(0,1-(age-JUMP_DURATION)/.24):1;
  const power=landing?fade:Math.sin(phase*Math.PI),color=skin.color;
  ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=fade*.87;
  const ring=(xx,yy,rx,ry,angle,col,width)=>{
    ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.ellipse(xx,yy,rx,ry,angle,0,Math.PI*2);ctx.stroke();
  };
  const radius=h*(.22+.49*(landing?1-fade:Math.min(1,phase*4)));
  ring(x,p.y,radius,radius*.23,0,color,2.5);
  ring(x,p.y,radius*.79,radius*.17,0,'#fff4db',1.2);
  if(reduced){ctx.restore();return}
  if(!landing){
    for(const side of [-1,1]){
      const g=ctx.createLinearGradient(x,y,x,p.y);
      g.addColorStop(0,color+'bb');g.addColorStop(1,color+'00');
      ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x+side*h*.19,y-h*.12);
      ctx.quadraticCurveTo(x+side*h*.59,cy+lift*.92,x+side*h*.11,p.y);
      ctx.quadraticCurveTo(x+side*h*.25,y+lift*.47,x+side*h*.04,y-h*.06);ctx.fill();
    }
    ctx.globalAlpha=.96*power;
    if(skin.id==='abyss'){
      // Orbiting violet stars and a crown above the runner.
      for(const side of [-1,1])ring(x,cy,h*.57,h*.17,side*(.38+.22*phase),side===1?color:'#7fc5ff',2);
      for(let i=0;i<6;i++){
        const a=age*5+i*Math.PI/3;
        spark(x+h*.52*Math.cos(a),cy+h*.31*Math.sin(a*2),h*.044,'#fbe5ff');
      }
      ctx.save();ctx.translate(x,y-h*1.06);ctx.scale(h*.125,h*.125);
      polygon([[-1,-.62],[-.43,-.12],[0,-.95],[.43,-.12],[1,-.62],[.76,.35],[-.76,.35]],'#be81ff99','#ffedb3',.085);
      ctx.restore();
    }else if(skin.id==='phoenix'){
      for(const side of [-1,1])for(let i=0;i<6;i++){
        const xx=x+side*h*(.74-i*.055),yy=cy+h*(-.54+i*.139);
        polygon([[x,cy+h*.36],[xx,yy],[xx-side*h*.08,yy+h*.18],[x+side*h*.12,cy+h*.4]],i%2?'#ff5d227a':'#ffab287a','#ffd477',1.2);
      }
    }else if(skin.id==='chrono'){
      ring(x,cy,h*.59,h*.59,0,color,1.5);
      for(let i=0;i<24;i++){
        const a=age*1.7+i*Math.PI/12,dx=Math.cos(a)*h,dy=Math.sin(a)*h;
        line(x+dx*.53,cy+dy*.53,x+dx*.6,cy+dy*.6,i%3?'#89f7ff':'#fffbd8',i%3?1:3);
      }
      line(x,cy,x+h*.5*Math.sin(age*7),cy-h*.5*Math.cos(age*7),'#fffacb',2.5);
    }else{
      for(let j=0;j<3;j++){
        const a=age*4+j*2.09;
        ring(x,cy,h*.62,h*.25,a,[color,'#74b7ff','#ff92de'][j],2);
        spark(x+h*.62*Math.cos(a),cy+h*.62*Math.sin(a),h*.052,'#ffedff');
      }
    }
  }
  const n=quality<.8?9:18;
  for(let i=0;i<n;i++){
    const f=(age*1.45+i*.618)%1,d=h*(.13+.47*f),a=i*2.4+phase;
    const yy=landing?p.y-h*.5*f:p.y-f*(lift+h*.92);
    ctx.globalAlpha=fade*(1-f);
    spark(x+Math.sin(a)*d,yy,h*(.018+.025*(1-f)),i%3?color:'#fff6dc');
  }
  ctx.restore();
}
function drawEffect(){
  if(!race.effect)return;
  const {item,start,points}=race.effect,age=race.elapsed-start,duration=.95;
  if(age>duration)return;
  const k=Math.min(1,age/duration),fade=1-k,color=item==='ruler'?'#78fff5':item==='emergency'?'#ffc75a':'#c98aff';
  const origin=project(0,race.position);
  ctx.save();ctx.globalAlpha=fade;
  if(item==='emergency')drawNova(origin,k,points);
  if(item==='bomb'){
    // One screen-wide expanding shock ring; keep the road and next obstacle visible.
    const rr=Math.max(W,H)*(.06+k*.92),cy=H*.63;
    for(let i=0;i<3;i++){
      const r=rr*(1-i*.14);ctx.beginPath();ctx.ellipse(W/2,cy,r,r*.54,0,0,Math.PI*2);
      ctx.strokeStyle=i===0?'#f8d7ff':i===1?'#ce64ff':'#78dfff';ctx.lineWidth=Math.max(1,6*(1-k)-i);ctx.stroke();
    }
    const count=quality<.8?12:24;
    for(let i=0;i<count;i++){
      const ang=i*Math.PI*2/count+.12,rad=rr*(.78+(i%3)*.1),x=W/2+Math.cos(ang)*rad,y=cy+Math.sin(ang)*rad*.54;
      line(x,y,x-Math.cos(ang)*rr*.12,y-Math.sin(ang)*rr*.08,i%2?'#fbb4fc':'#a9f6ff',2.5*fade);
    }
  }
  for(const point of points){
    const z=point.at-race.distance;if(z>FAR||z<-90)continue;
    const p=project(z,point.lane),r=Math.max(9,H*.053*p.scale)*(1+k*3.7),y=p.y-r*.35;
    if(item==='ruler'){
      const fire=Math.min(1,age/.17),sx=origin.x,sy=origin.y-runnerHeight()*.48,ex=sx+(p.x-sx)*fire,ey=sy+(y-sy)*fire;
      line(sx,sy,ex,ey,'#32eacb99',18*fade,7);line(sx,sy,ex,ey,'#e5fff8',3*fade,6);
      ctx.save();ctx.translate(ex,ey);ctx.rotate(Math.atan2(y-sy,p.x-sx)+Math.PI/2);
      polygon([[-r*.19,-r*.7],[r*.19,-r*.7],[r*.19,r*.7],[-r*.19,r*.7]],'#efffc8','#88fff5',1);ctx.restore();
    }
    for(let j=0;j<2;j++){
      const rad=r*(1-j*.22);ctx.beginPath();ctx.arc(p.x,y,rad,0,Math.PI*2);ctx.strokeStyle=j?'#fff4d4':color;ctx.lineWidth=Math.max(.75,r*.055);ctx.stroke();
    }
    const n=quality<.8?6:10;
    for(let i=0;i<n;i++){const a=i*Math.PI*2/n+k*1.2,rad=r*(.9+(i%3)*.19),px=p.x+Math.cos(a)*rad,py=y+Math.sin(a)*rad;
      polygon([[px,py-r*.12],[px+r*.12,py],[px,py+r*.18],[px-r*.12,py]],i%2?color:'#ffe8b4');
    }
  }
  ctx.restore();
}
function drawJumpVFX(p,h,lift){
  if(race.inBonus||race.mode==='ready')return;
  const age=race.elapsed-race.jumpStarted;
  if(!Number.isFinite(age)||age<0||age>JUMP_DURATION+.24)return;
  const phase=Math.min(1,age/JUMP_DURATION),landing=age>=JUMP_DURATION,landAge=age-JUMP_DURATION;
  ctx.save();
  const skin=skinFor(active().skin);
  if(skin.box||skin.gift){drawMythicJump(p,h,lift,age,phase,landing,skin);ctx.restore();return}
  // A take-off and landing ring plus a luminous curved trail; these are cosmetic, not collision bounds.
  const kick=landing?Math.min(1,landAge/.24):Math.min(1,age/.32);
  ctx.globalAlpha=landing?(1-kick)*.8:(1-kick)*.65;
  for(let j=0;j<2;j++){
    const r=h*(.11+kick*.54+j*.065);
    ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*.23,0,0,Math.PI*2);ctx.strokeStyle=j?'#bd9dff':'#65ffe0';ctx.lineWidth=2.5-1*j;ctx.stroke();
  }
  if(!landing&&lift>1){
    const strength=Math.sin(Math.PI*phase);ctx.globalAlpha=.74;
    const y=p.y-lift,curve=h*.13;
    for(const side of [-1,1]){
      ctx.beginPath();ctx.moveTo(p.x+side*h*.05,y+h*.05);
      ctx.quadraticCurveTo(p.x+side*curve*(1+strength),p.y-lift*.48,p.x+side*h*.03,p.y);
      ctx.strokeStyle=side===-1?'#8c70ff':'#5bffe2';ctx.lineWidth=3+strength*3;ctx.stroke();
    }
    const n=quality<.8?8:15;
    for(let i=0;i<n;i++){
      const f=(i+1)/(n+1),side=i%2===0?-1:1,xx=p.x+side*h*(.05+.12*Math.sin(f*Math.PI))*(1+.25*Math.sin(age*17+i)),yy=p.y-lift*f;
      const size=Math.max(1.5,h*.019*(1-f*.6));ctx.globalAlpha=.45+.45*f;
      polygon([[xx,yy-size*2],[xx+size,yy],[xx,yy+size*2],[xx-size,yy]],i%3?'#8bffec':'#d4b1ff');
    }
    ctx.globalAlpha=.9;ctx.beginPath();ctx.ellipse(p.x,y+h*.08,h*.18,h*.035,0,0,Math.PI*2);ctx.strokeStyle='#e9fff3';ctx.lineWidth=2;ctx.stroke();
  }
  ctx.restore();
}
function drawRunner(t){
  const p=project(0,race.position),h=runnerHeight(),active=race.mode==='running';
  const lift=race.jumpHeight*h*.98;
  const bob=active&&!reduced&&!race.jumping?Math.abs(Math.sin(t*15*(race.speed.units/170)))*h*.026:0;
  const movement=race.lane-race.position,tilt=reduced?0:Math.max(-.10,Math.min(.10,movement*.15))+(active?Math.sin(t*13)*.012:0);
  if(race.flash>0){ctx.save();ctx.globalAlpha=race.flash*2.4;const aura=ctx.createRadialGradient(p.x,p.y-h*.42,0,p.x,p.y-h*.42,h*.65);aura.addColorStop(0,'#ffe48955');aura.addColorStop(1,'#ffd18b00');ellipse(p.x,p.y-h*.42,h*.63,h*.65,aura);ctx.restore()}
  const gl=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,h*.5);gl.addColorStop(0,'#31f0e04b');gl.addColorStop(1,'#30eee000');ellipse(p.x,p.y,h*.47,h*.1,gl);ellipse(p.x,p.y+3,h*.26,h*.065,'#0306169a');
  drawJumpVFX(p,h,lift);
  if(lift>0&&!reduced){const beam=ctx.createLinearGradient(p.x,p.y-lift,p.x,p.y);beam.addColorStop(0,'#3cfedb70');beam.addColorStop(1,'#3cfedb00');ctx.fillStyle=beam;ctx.fillRect(p.x-h*.09,p.y-lift,h*.18,lift);ellipse(p.x,p.y,h*.22,h*.045,'#5cfff850')}
  if(runner.complete&&runner.naturalWidth){
    const stretch=race.jumping?1-.05*race.jumpHeight:active&&!reduced?1+Math.sin(t*15)*.023:1;
    paintRunner(p.x,p.y-bob-lift,h,tilt,stretch,active&&!race.jumping&&!reduced&&Math.sin(t*7.5)<0);
  }else{
    actor.hidden=true;
    ctx.save();ctx.translate(p.x,p.y-bob-lift);ctx.rotate(tilt);
    ellipse(0,-h*.72,h*.16,h*.17,'#e9be9a');ellipse(0,-h*.84,h*.17,h*.07,'#111827');
    polygon([[-h*.16,-h*.54],[h*.16,-h*.54],[h*.12,-h*.17],[-h*.12,-h*.17]],'#143650','#52eadc',2);line(-h*.05,-h*.2,-h*.1,0,'#34465e',h*.08);line(h*.05,-h*.2,h*.14,0,'#34465e',h*.08);
    ctx.restore();
  }
  drawRankBadge(p.x,p.y-bob-lift,h);
}
function drawRankBadge(x,y,h){
  const color=race.difficulty.color,rank=race.level,sz=Math.max(15,h*.105);
  const gap=Math.max(h*.51,(runner.naturalWidth?runner.naturalWidth/runner.naturalHeight:1)*h*.5+sz+3);
  const xx=Math.max(sz*1.25,Math.min(W-sz*1.25,x-gap)),yy=y-h*.64;
  ctx.save();ctx.translate(xx,yy);ctx.shadowColor=color;ctx.shadowBlur=quality>.95?4:0;
  polygon([[0,-sz*1.08],[sz*.91,-sz*.62],[sz*.8,sz*.55],[0,sz*1.05],[-sz*.8,sz*.55],[-sz*.91,-sz*.62]],'#121830e8',color,Math.max(1,sz*.075));
  ctx.shadowBlur=0;
  if(rank===3){
    polygon([[-sz*.62,-sz*.28],[-sz*.30,.12*sz],[0,-sz*.58],[sz*.3,.12*sz],[sz*.62,-sz*.28],[sz*.44,sz*.45],[-sz*.44,sz*.45]],color,'#fff0fc',sz*.04);
    for(const a of [-.62,0,.62])ellipse(a*sz,a===0?-sz*.6:-sz*.3,sz*.10,sz*.10,'#fff5de');
  }else{
    polygon([[0,-sz*.65],[sz*.53,0],[0,sz*.56],[-sz*.53,0]],color,'#fff4db',sz*.045);
    if(rank>0)polygon([[0,-sz*.4],[sz*.29,0],[0,sz*.3],[-sz*.29,0]],'#21395555','#fff9',sz*.045);
    if(rank===2){line(-sz*.75,sz*.08,-sz*.53,sz*.36,color,sz*.07);line(sz*.75,sz*.08,sz*.53,sz*.36,color,sz*.07)}
  }
  ctx.font='800 '+Math.max(10,sz*.63)+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='top';ctx.lineWidth=3;ctx.strokeStyle='#070b19';ctx.strokeText(race.difficulty.name,0,sz*1.1);ctx.fillStyle=color;ctx.fillText(race.difficulty.name,0,sz*1.1);
  ctx.restore();
}
function drawStreaks(t,distance){
  if(reduced||race.mode!=='running')return;
  ctx.save();ctx.globalAlpha=.7;
  const count=quality<.85?10:16+race.level*2;
  for(let i=0;i<count;i++){
    const phase=((i*0.193+t*(.33+race.level*.08))%1),side=i%2===0?-1:1;
    const p=project(FAR*(1-phase));const x=cx+side*p.half*(1.2+((i*7)%13)/13);const y=p.y;
    const len=5+phase*phase*(race.level>=3?37:20);
    line(x,y,x+side*len*.38,y+len,i%3===0?'#ff4eaa77':'#6ee8ff66',Math.max(.4,phase*1.3));
  }
  ctx.restore();
}
function render(t){
  geometry();
  if(race.mode==='ready')actor.hidden=true;
  if(race.inBonus){
    drawBonusSpace(t);drawRoad(race.bonus.distance);
    for(let i=race.bonus.rows.length-1;i>=0;i--){const r=race.bonus.rows[i];
      const z=r.at-race.bonus.distance;if(r.checked||z>FAR||z<-66)continue;
      for(let lane=0;lane<3;lane++){if(lane===r.bomb)drawBonusBomb(z,lane,t);else drawCoin(z,lane,t)}
    }
    drawRunner(t);return;
  }
  drawCity();
  const running=race.mode==='running';
  const roadDistance=race.distance+(race.mode==='ready'?idle*35:0);
  drawRoad(roadDistance);
  if(race.mode!=='ready'){
    for(let i=race.rows.length-1;i>=0;i--){const r=race.rows[i];
      const z=r.at-race.distance;if(z>FAR||z<-66)continue;
      for(const lane of r.blocked)drawObstacle(z,lane,r.kinds?.[lane]??0);
      if(!r.checked)drawPickup(z,r.safe,t,r.collectible);
    }
    for(const portal of race.portals)if(!portal.checked&&portal.at-race.distance<=FAR)drawPortal(portal.at-race.distance,portal.lane,t);
    drawStreaks(t,race.distance);
    drawEffect();drawRunner(t);
  }else{
    for(const r of race.rows){const z=r.at;if(z>FAR)continue;for(const lane of r.blocked)drawObstacle(z,lane,r.kinds?.[lane]??0);drawPickup(z,r.safe,t,r.collectible)}
  }
}
let hUpdate=0;
function frame(ts){
  const frameMs=Math.max(0,ts-last),dt=Math.min(.10,frameMs/1000);last=ts;now=ts;
  if(race.mode==='running'&&frameMs>1&&frameMs<250){
    frameAvg=frameAvg*.94+frameMs*.06;
    if(ts-qualityStamp>1800){
      if(frameAvg>23&&quality>.68){quality=Math.max(.68,quality-.12);resize();qualityStamp=ts}
      else if(frameAvg<15&&quality<1&&ts-qualityStamp>8000){quality=Math.min(1,quality+.08);resize();qualityStamp=ts}
    }
  }
  if(race.mode==='ready')idle+=dt;
  if(race.mode==='running'){
    const oldScore=race.score,oldBonus=race.bonus?.points||0;
    accumulator=Math.min(.10,accumulator+dt);
    while(accumulator+1e-8>=PHYSICS_STEP&&race.mode==='running'){race.step(PHYSICS_STEP);accumulator-=PHYSICS_STEP}

    if(race.bonusEvent!==lastBonusEvent){
      lastBonusEvent=race.bonusEvent;
      if(race.inBonus&&race.mode==='running'){sound.setRate(1.44);note('黑洞开启 · 左右变道，保住20秒！');}
      else if(race.mode!=='lost'){sound.setSpeed(race.speed.km);note('黑洞通过 · +' + race.bonus.points + ' 分已结算');}
    }else if(race.inBonus&&race.bonus.points>oldBonus)note('+'+BONUS_CHIP+' 星核积分 · 待结算');
    if(race.pickupCounter!==lastPickup){
      lastPickup=race.pickupCounter;const p=race.lastPickup;note(p.full?ITEMS[p.item].name+' 已满 · +10 分':'获得 '+ITEMS[p.item].name+' · '+ITEMS[p.item].key+' 使用');
    }else if(race.score>oldScore&&race.mode==='running'&&!(race.bonus&&!race.bonus.active&&race.bonus.elapsed===BONUS_SECONDS&&race.bonus.points===race.score-oldScore))note('+'+(race.score-oldScore)+' 知识积分');
  }
  if(race.mode!==prevMode){if(race.mode==='won'||race.mode==='lost')result();prevMode=race.mode;updateHUD()}
  hUpdate+=dt;if(race.mode==='running'&&hUpdate>.10){updateHUD();hUpdate=0}
  if(noticeTime&&ts>noticeTime){$('velocityNote').classList.remove('show');noticeTime=0}
  if(race.mode==='running'||renderDirty||lastRenderedMode!==race.mode){
    render(race.inBonus?race.bonus.elapsed:race.mode==='ready'?idle:race.elapsed);
    renderDirty=false;lastRenderedMode=race.mode;lastRenderTs=ts;
  }
  requestAnimationFrame(frame);
}
cloud=createCloud({data,storage,persist:persistLocal,canApply:()=>race.mode==='ready',onStatus:(status)=>{if(playerUI)playerUI.cloudStatus();$('cloudMainStatus').textContent=cloud.isOnline()?(status.includes('已同步')?'当前玩家 · 云端':'当前玩家 · 待同步'):'当前玩家 · 本机'},onChanged:()=>{selected=normalizeSettings(active().settings);selected.stage=Math.min(selected.stage,unlocked(selected));menuSync();if(playerUI.isOpen())playerUI.render()}});
const playerUI=createPlayerUI({data,cloud,save:saveProfiles,settings:()=>selected,onChanged:()=>{
  selected=normalizeSettings(active().settings);selected.stage=Math.min(selected.stage,unlocked(selected));menuSync();
},onClose:()=>{visible('intro');$('profileOpen').focus({preventScroll:true})}});
$('resultRankBtn').addEventListener('click',()=>{home();visible('center');playerUI.show('rank')});
for(const [button,panel] of [['profileOpen','profile'],['shopOpen','shop'],['rankOpen','rank']]){
  $(button).addEventListener('click',()=>{if(race.mode!=='ready')return;visible('center');playerUI.show(panel)});
}
menuSync(false);cloud.refresh();requestAnimationFrame(frame);
