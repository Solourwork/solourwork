// Speed is determined solely by rank; 10 world units represent one metre.
const makeSpeed=km=>Object.freeze({km,units:km*(100/36)});
export const DIFFICULTIES=Object.freeze({
  bronze:Object.freeze({name:'青铜',density:'低密度',speed:makeSpeed(48),level:0,spacing:485,doubleChance:.07,color:'#d69a70'}),
  silver:Object.freeze({name:'白银',density:'中密度',speed:makeSpeed(60),level:1,spacing:390,doubleChance:.20,color:'#b8d3e9'}),
  gold:Object.freeze({name:'黄金',density:'高密度',speed:makeSpeed(76),level:2,spacing:325,doubleChance:.42,color:'#ffd26f'}),
  king:Object.freeze({name:'王者',density:'极高密度',speed:makeSpeed(92),level:3,spacing:268,doubleChance:.63,color:'#eb89ff'}),
});
export const CHALLENGES=Object.freeze({time:'限时挑战赛',score:'积分挑战赛'});
export const SCORE_BOOK=10,SCORE_CHIP=20,FAR=1100,JUMP_DURATION=.95,JUMP_CLEARANCE=.68;
export const DEFAULT_SETTINGS=Object.freeze({difficulty:'silver',challenge:'time',stage:1});
export const stageTarget=(challenge,stage)=>{
  const n=Math.max(1,Math.floor(Number(stage))||1);
  return challenge==='score'?(n===1?100:(n-1)*500):n*60;
};
export const progressKey=({difficulty,challenge})=>difficulty+':'+challenge;
export function normalizeSettings(s={}){
  return {difficulty:Object.hasOwn(DIFFICULTIES,s.difficulty)?s.difficulty:DEFAULT_SETTINGS.difficulty,
    challenge:Object.hasOwn(CHALLENGES,s.challenge)?s.challenge:DEFAULT_SETTINGS.challenge,
    stage:Number.isSafeInteger(Number(s.stage))&&Number(s.stage)>=1?Number(s.stage):1};
}
export class Race {
  constructor(random=Math.random,settings=DEFAULT_SETTINGS){this.random=random;this.reset(settings)}
  reset(settings=this.settings){
    this.settings=normalizeSettings(settings);this.mode='ready';this.elapsed=0;this.distance=0;this.coins=0;
    this.score=0;this.passedBooks=0;this.jumpStarted=-Infinity;this.lane=1;this.position=1;this.rows=[];this.lastRow=0;
    this.flash=0;this.reason='';this.fill();
  }
  get difficulty(){return DIFFICULTIES[this.settings.difficulty]}
  get speed(){return this.difficulty.speed}
  get level(){return this.difficulty.level}
  jumpHeightAt(t){const p=(t-this.jumpStarted)/JUMP_DURATION;return p>0&&p<1?4*p*(1-p):0}
  get jumpHeight(){return this.jumpHeightAt(this.elapsed)}
  get jumping(){return this.elapsed-this.jumpStarted<JUMP_DURATION}
  get target(){return stageTarget(this.settings.challenge,this.settings.stage)}
  get isTime(){return this.settings.challenge==='time'}
  get duration(){return this.isTime?this.target:Infinity}
  get progress(){return Math.min(1,(this.isTime?this.elapsed:this.score)/this.target)}
  start(settings=this.settings){this.reset(settings);this.mode='running'}
  pause(){if(this.mode==='running')this.mode='paused'}
  resume(){if(this.mode==='paused')this.mode='running'}
  move(delta){if(this.mode==='running')this.lane=Math.max(0,Math.min(2,this.lane+delta))}
  jump(){if(this.mode!=='running'||this.jumping)return false;this.jumpStarted=this.elapsed;return true}
  fill(){
    while(this.lastRow < this.distance+FAR+350){
      const d=this.difficulty;
      // Higher ranks have shorter gaps and a greater chance of two obstructed lanes.
      // Never block all three; the shortest spacing is still traversable at maximum speed.
      const tightening=Math.min(.08,this.elapsed*.00035);
      const space=this.lastRow===0?525:Math.max(245,d.spacing*(1-tightening))+this.random()*62;
      this.lastRow+=space;
      const safe=Math.floor(this.random()*3);
      const remaining=[0,1,2].filter(n=>n!==safe);
      const double=this.lastRow>800&&this.random()<Math.min(.84,d.doubleChance+Math.min(.14,this.elapsed*.001));
      const blocked=double?remaining:[remaining[Math.floor(this.random()*remaining.length)]];
      this.rows.push({at:this.lastRow,safe,blocked,kind:Math.floor(this.random()*3),checked:false,collected:false});
    }
  }
  step(dt){
    if(this.mode!=='running'||!Number.isFinite(dt)||dt<=0)return;
    if(this.isTime)dt=Math.min(dt,Math.max(0,this.duration-this.elapsed));
    const before=this.distance,previousTime=this.elapsed;
    this.elapsed+=dt;this.distance+=this.speed.units*dt;
    this.position+=(this.lane-this.position)*Math.min(1,dt*14);
    if(Math.abs(this.position-this.lane)<.002)this.position=this.lane;
    this.flash=Math.max(0,this.flash-dt);
    for(const row of this.rows){
      if(row.checked||this.distance<row.at)continue;
      if(before<=row.at&&this.distance>=row.at){
        row.checked=true;
        const collisionTime=previousTime+(row.at-before)/this.speed.units;
        const cleared=this.jumpHeightAt(collisionTime)>=JUMP_CLEARANCE;
        if(!cleared&&row.blocked.some(l=>Math.abs(this.position-l)<.51)){
          this.mode='lost';this.reason='撞上书堆';return;
        }
        this.passedBooks+=row.blocked.length;
        this.score+=row.blocked.length*SCORE_BOOK;
        if(Math.abs(this.position-row.safe)<.49){
          row.collected=true;this.coins++;this.score+=SCORE_CHIP;this.flash=.35;
        }
        if(!this.isTime&&this.score>=this.target){this.mode='won';return}
      }
    }
    this.rows=this.rows.filter(r=>r.at-this.distance>-140);this.fill();
    if(this.isTime&&this.elapsed>=this.duration-1e-8){this.elapsed=this.duration;this.mode='won'}
  }
}
