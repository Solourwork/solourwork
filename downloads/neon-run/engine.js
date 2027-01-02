// Speed is determined solely by rank; 10 world units represent one metre.
const makeSpeed=km=>Object.freeze({km,units:km*(100/36)});
export const DIFFICULTIES=Object.freeze({
  bronze:Object.freeze({name:'青铜',density:'低密度',speed:makeSpeed(48),level:0,spacing:485,doubleChance:.07,color:'#d69a70'}),
  silver:Object.freeze({name:'白银',density:'中密度',speed:makeSpeed(60),level:1,spacing:390,doubleChance:.20,color:'#b8d3e9'}),
  gold:Object.freeze({name:'黄金',density:'高密度',speed:makeSpeed(76),level:2,spacing:325,doubleChance:.42,color:'#ffd26f'}),
  king:Object.freeze({name:'王者',density:'极高密度',speed:makeSpeed(92),level:3,spacing:268,doubleChance:.63,color:'#eb89ff'}),
});
export const CHALLENGES=Object.freeze({time:'限时挑战赛',score:'积分挑战赛'});
export const OBSTACLES=Object.freeze([{id:'books',name:'书堆'},{id:'shelf',name:'书架'},{id:'eraser',name:'橡皮堆'},{id:'case',name:'文具盒堆'}]);
export const PICKUP_CYCLE=48;
// Exactly three rulers and one bomb per complete 48-row block.
export const pickupForRow=n=>{const slot=((n-1)%PICKUP_CYCLE)+1;return [6,20,34].includes(slot)?'ruler':slot===44?'bomb':'chip'};
export const EMERGENCY_COST=1000,DOUBLE_TAP_MS=350;
export const ITEMS=Object.freeze({ruler:{name:'教尺',cap:2,key:'Q'},bomb:{name:'能量炸弹',cap:1,key:'E'}});
export const BONUS_SECONDS=20,BONUS_CHIP=40,BONUS_WAVES=20;
export const SCORE_BOOK=10,SCORE_CHIP=20,FAR=1100,JUMP_DURATION=.95;
// Collision widths are fractions of a lane; use a forgiving central body hitbox, not the sprite's decorative edges.
export const HITBOXES=Object.freeze([
  {halfWidth:.39,clearance:.42},{halfWidth:.43,clearance:.53},
  {halfWidth:.34,clearance:.34},{halfWidth:.36,clearance:.36}
]);
export const BOMB_HITBOX=.38, LANE_RESPONSE=19;
export const positionAt=(start,lane,dt)=>lane+(start-lane)*Math.exp(-LANE_RESPONSE*Math.max(0,dt));
export const hitsObstacle=(position,lane,jumpHeight,kind=0)=>{
  const hitbox=HITBOXES[kind]||HITBOXES[0];
  return Math.abs(position-lane)<hitbox.halfWidth&&jumpHeight<hitbox.clearance;
};
export const DEFAULT_SETTINGS=Object.freeze({difficulty:'silver',challenge:'time',stage:1});
export const stageTarget=(challenge,stage)=>{
  const n=Math.max(1,Math.floor(Number(stage))||1);
  return challenge==='score'?(n===1?100:(n-1)*500):n*60;
};
export const progressKey=({difficulty,challenge})=>difficulty+':'+challenge;
export function normalizeSettings(s={}){
  s=s||{};
  return {difficulty:Object.hasOwn(DIFFICULTIES,s.difficulty)?s.difficulty:DEFAULT_SETTINGS.difficulty,
    challenge:Object.hasOwn(CHALLENGES,s.challenge)?s.challenge:DEFAULT_SETTINGS.challenge,
    stage:Number.isSafeInteger(Number(s.stage))&&Number(s.stage)>=1?Number(s.stage):1};
}
export class Race {
  constructor(random=Math.random,settings=DEFAULT_SETTINGS){this.random=random;this.reset(settings)}
  reset(settings=this.settings){
    this.settings=normalizeSettings(settings);this.mode='ready';this.elapsed=0;this.distance=0;this.coins=0;
    this.score=0;this.passedBooks=0;this.jumpStarted=-Infinity;this.lane=1;this.position=1;this.rows=[];this.lastRow=0;this.rowCount=0;
    this.bombTap=null;this.emergencySpent=0;this.inventory={ruler:0,bomb:0};this.lastPickup=null;this.pickupCounter=0;this.effect=null;
    this.flash=0;this.reason='';this.jumpCounter=0;this.portals=[];this.bonus=null;this.bonusEvent=0;this.fill();
  }
  get difficulty(){return DIFFICULTIES[this.settings.difficulty]}
  get speed(){return this.difficulty.speed}
  get level(){return this.difficulty.level}
  get portal(){return this.portals.find(p=>!p.checked)||null}
  get portalLimit(){return this.settings.stage===1?1:2}
  get inBonus(){return !!this.bonus?.active}
  get bonusRemaining(){return this.inBonus?Math.max(0,BONUS_SECONDS-this.bonus.elapsed):0}
  get displayScore(){return this.score+(this.inBonus?this.bonus.points:0)}
  jumpHeightAt(t){const p=(t-this.jumpStarted)/JUMP_DURATION;return p>0&&p<1?4*p*(1-p):0}
  get jumpHeight(){return this.jumpHeightAt(this.elapsed)}
  get jumping(){return this.elapsed-this.jumpStarted<JUMP_DURATION}
  get target(){return stageTarget(this.settings.challenge,this.settings.stage)}
  get isTime(){return this.settings.challenge==='time'}
  get duration(){return this.isTime?this.target:Infinity}
  get progress(){return Math.min(1,(this.isTime?this.elapsed:this.score)/this.target)}
  start(settings=this.settings){this.reset(settings);this.mode='running'}
  pause(){this.bombTap=null;if(this.mode==='running')this.mode='paused'}
  resume(){if(this.mode==='paused')this.mode='running'}
  move(delta){if(this.mode==='running')this.lane=Math.max(0,Math.min(2,this.lane+delta))}
  jump(){if(this.mode!=='running'||this.inBonus||this.jumping)return false;this.jumpStarted=this.elapsed;this.jumpCounter++;return true}
  fill(){
    while(this.lastRow < this.distance+FAR+350){
      const d=this.difficulty;
      const tightening=Math.min(.08,this.elapsed*.00035);
      const space=this.lastRow===0?525:Math.max(245,d.spacing*(1-tightening))+this.random()*62;
      const previous=this.lastRow;this.lastRow+=space;this.rowCount++;
      const safe=Math.floor(this.random()*3);
      const remaining=[0,1,2].filter(n=>n!==safe);
      const double=this.lastRow>800&&this.random()<Math.min(.84,d.doubleChance+Math.min(.14,this.elapsed*.001));
      const blocked=double?remaining:[remaining[Math.floor(this.random()*remaining.length)]];
      // Power-ups are intentionally rare; a bomb appears only after three rulers.
      const collectible=pickupForRow(this.rowCount);
      // One portal in stage 1, two from stage 2; do not replace ordinary pickups.
      const first=this.settings.challenge==='score'?(this.settings.stage===1?2:4):6;
      const second=this.isTime?Math.max(first+8,Math.floor(this.target*.60*this.speed.units/(d.spacing+31))):first+5;
      if(this.rowCount===first||(this.portalLimit===2&&this.rowCount===second)){
        this.portals.push({at:previous+space*.43,lane:this.rows.at(-1)?.safe??safe,checked:false});
      }
      const kinds=Object.fromEntries(blocked.map(l=>[l,Math.floor(this.random()*OBSTACLES.length)]));
      this.rows.push({at:this.lastRow,safe,blocked,kinds,collectible,checked:false,collected:false});
    }
  }
  pressBomb(player,stamp){
    if(this.mode!=='running'||this.inBonus){this.bombTap=null;return {ok:false,reason:'blocked'}}
    if(this.inventory.bomb>0){
      this.bombTap=null;
      return {...this.useItem('bomb'),item:'bomb'};
    }
    if(!player||!Number.isFinite(player.wallet)||player.wallet<EMERGENCY_COST){
      this.bombTap=null;return {ok:false,reason:'funds'};
    }
    const delta=this.bombTap===null?Infinity:stamp-this.bombTap;
    if(delta<0||delta>DOUBLE_TAP_MS){
      this.bombTap=stamp;return {ok:false,reason:'armed'};
    }
    this.bombTap=null;
    const result=this.#clearObstacles('emergency');
    if(result.ok){player.wallet-=EMERGENCY_COST;player.updated=Date.now();this.emergencySpent+=EMERGENCY_COST}
    return {...result,item:'emergency'};
  }
  useItem(item){
    if(this.mode!=='running'||this.inBonus||!Object.hasOwn(ITEMS,item)||this.inventory[item]<1)return {ok:false,count:0};
    return this.#clearObstacles(item);
  }
  #clearObstacles(item){
    const visible=this.rows.filter(r=>!r.checked&&r.at>=this.distance&&r.at-this.distance<=FAR&&r.blocked.length).sort((a,b)=>a.at-b.at);
    if(!visible.length)return {ok:false,count:0};
    let targets=[];
    if(item==='ruler'){
      // Prioritize the nearest obstacle directly in the selected lane, then the nearest on-screen obstacle.
      const row=visible.find(r=>r.blocked.includes(this.lane))||visible[0];
      const lane=row.blocked.includes(this.lane)?this.lane:row.blocked[0];
      targets=[{row,lane}];
    }else{targets=visible.flatMap(row=>row.blocked.map(lane=>({row,lane})))}
    const points=targets.map(({row,lane})=>({at:row.at,lane,kind:row.kinds?.[lane]??0}));
    for(const {row,lane} of targets)row.blocked=row.blocked.filter(l=>l!==lane);
    if(item!=='emergency')this.inventory[item]--;
    this.score+=targets.length*SCORE_BOOK;this.passedBooks+=targets.length;
    this.effect={item,start:this.elapsed,points};this.flash=.35;
    if(!this.isTime&&this.score>=this.target)this.mode='won';
    return {ok:true,count:targets.length};
  }
  enterBonus(portal=this.portal){
    this.bombTap=null;if(!portal)return;portal.checked=true;
    // A fast, clearly telegraphed twenty-wave course. Each wave has one lethal bomb and two scoring lanes.
    const units=this.speed.units*1.18;
    const rows=Array.from({length:BONUS_WAVES},(_,i)=>{
      const bomb=Math.min(2,Math.floor(this.random()*3));
      return {at:units*(1.4+i*.92),bomb,checked:false};
    });
    this.bonus={active:true,elapsed:0,distance:0,units,rows,points:0,collected:0};
    this.jumpStarted=-Infinity;this.effect=null;this.flash=.35;this.bonusEvent++;
  }
  stepBonus(dt){
    const b=this.bonus;
    dt=Math.min(dt,BONUS_SECONDS-b.elapsed);
    const before=b.distance,previousTime=b.elapsed,previousPosition=this.position;
    b.elapsed+=dt;b.distance+=b.units*dt;
    this.position=positionAt(previousPosition,this.lane,dt);
    if(Math.abs(this.position-this.lane)<.002)this.position=this.lane;
    this.flash=Math.max(0,this.flash-dt);
    for(const row of b.rows){
      if(row.checked||row.at>b.distance||row.at<before)continue;
      row.checked=true;
      const crossing=Math.max(0,(row.at-before)/b.units),crossPosition=positionAt(previousPosition,this.lane,crossing);
      if(Math.abs(crossPosition-row.bomb)<BOMB_HITBOX){
        b.elapsed=previousTime+crossing;b.distance=row.at;this.position=crossPosition;
        b.points=0;this.mode='lost';this.reason='撞上黑洞炸弹';this.bonusEvent++;return;
      }
      const lane=Math.round(crossPosition);
      if(lane!==row.bomb&&Math.abs(crossPosition-lane)<.49){
        b.points+=BONUS_CHIP;b.collected++;this.flash=.35;
      }
    }
    if(b.elapsed>=BONUS_SECONDS-1e-8){
      b.elapsed=BONUS_SECONDS;b.active=false;this.score+=b.points;this.coins+=b.collected;
      this.flash=.35;this.bonusEvent++;
      if(!this.isTime&&this.score>=this.target)this.mode='won';
    }
  }
  step(dt){
    if(this.mode!=='running'||!Number.isFinite(dt)||dt<=0)return;
    if(this.inBonus){this.stepBonus(dt);return}
    if(this.isTime)dt=Math.min(dt,Math.max(0,this.duration-this.elapsed));
    const before=this.distance,previousTime=this.elapsed,previousPosition=this.position;
    const portal=this.portal;
    if(portal&&!portal.checked&&portal.at>=before&&portal.at<=before+this.speed.units*dt)dt=(portal.at-before)/this.speed.units;
    this.elapsed+=dt;this.distance+=this.speed.units*dt;
    this.position=positionAt(previousPosition,this.lane,dt);
    if(Math.abs(this.position-this.lane)<.002)this.position=this.lane;
    this.flash=Math.max(0,this.flash-dt);
    if(this.effect&&this.elapsed-this.effect.start>.95)this.effect=null;
    for(const row of this.rows){
      if(row.checked||this.distance<row.at)continue;
      if(before<=row.at&&this.distance>=row.at){
        row.checked=true;
        const crossing=Math.max(0,(row.at-before)/this.speed.units);
        const collisionTime=previousTime+crossing,crossPosition=positionAt(previousPosition,this.lane,crossing);
        const height=this.jumpHeightAt(collisionTime);
        const hit=row.blocked.find(l=>hitsObstacle(crossPosition,l,height,row.kinds?.[l]??0));
        if(hit!==undefined){
          this.elapsed=collisionTime;this.distance=row.at;this.position=crossPosition;
          this.mode='lost';this.reason='撞上'+(OBSTACLES[row.kinds?.[hit]??0]?.name??'障碍');return;
        }
        this.passedBooks+=row.blocked.length;
        this.score+=row.blocked.length*SCORE_BOOK;
        if(Math.abs(crossPosition-row.safe)<.49){
          row.collected=true;const item=row.collectible||'chip';
          if(item==='chip'){this.coins++;this.score+=SCORE_CHIP;this.flash=.35;}
          else if(this.inventory[item]<ITEMS[item].cap){this.inventory[item]++;this.lastPickup={item,full:false};this.pickupCounter++;this.flash=.35;}
          else{this.score+=SCORE_BOOK;this.lastPickup={item,full:true};this.pickupCounter++;this.flash=.35;}
        }
        if(!this.isTime&&this.score>=this.target){this.mode='won';return}
      }
    }
    if(portal&&!portal.checked&&this.distance>=portal.at-1e-7){
      portal.checked=true;
      if(Math.abs(this.position-portal.lane)<.49&&this.jumpHeight<.40){this.enterBonus(portal);return}
    }
    while(this.rows.length&&this.rows[0].at-this.distance<=-140)this.rows.shift();this.fill();
    if(this.isTime&&this.elapsed>=this.duration-1e-8){this.elapsed=this.duration;this.mode='won'}
  }
}
