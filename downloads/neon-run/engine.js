export const SPEEDS=[{km:36,units:100},{km:48,units:135},{km:60,units:170},{km:76,units:218},{km:92,units:270}];
export const DURATION=60, FAR=1100;
export class Race {
  constructor(random=Math.random){this.random=random;this.reset()}
  reset(){
    this.mode='ready';this.elapsed=0;this.distance=0;this.coins=0;this.level=2;this.lane=1;this.position=1;this.rows=[];this.lastRow=0;this.flash=0;this.reason='';this.fill();
  }
  get speed(){return SPEEDS[this.level]}
  start(){this.reset();this.mode='running'}
  pause(){if(this.mode==='running')this.mode='paused'}
  resume(){if(this.mode==='paused')this.mode='running'}
  move(delta){if(this.mode==='running')this.lane=Math.max(0,Math.min(2,this.lane+delta))}
  changeSpeed(delta){if(this.mode==='running')this.level=Math.max(0,Math.min(SPEEDS.length-1,this.level+delta))}
  fill(){
    while(this.lastRow < this.distance+FAR+350){
      const space=this.lastRow===0?490:Math.max(305,365-this.elapsed*.8)+this.random()*70;
      this.lastRow+=space;
      const safe=Math.floor(this.random()*3);
      const remaining=[0,1,2].filter(n=>n!==safe);
      const double=this.lastRow>800 && this.random()<Math.min(.66,.20+this.elapsed*.007);
      const blocked=double?remaining:[remaining[Math.floor(this.random()*remaining.length)]];
      this.rows.push({at:this.lastRow,safe,blocked,kind:this.random()>.55?'crate':'barrier',checked:false,collected:false});
    }
  }
  step(dt){
    if(this.mode!=='running'||dt<=0)return;
    dt=Math.min(dt,DURATION-this.elapsed);
    const before=this.distance;
    this.elapsed+=dt;this.distance+=this.speed.units*dt;
    this.position+=(this.lane-this.position)*Math.min(1,dt*14);
    if(Math.abs(this.position-this.lane)<.002)this.position=this.lane;
    this.flash=Math.max(0,this.flash-dt);
    for(const row of this.rows){
      if(row.checked || this.distance<row.at)continue;
      if(before<=row.at && this.distance>=row.at){
        row.checked=true;
        if(row.blocked.some(l=>Math.abs(this.position-l)<.43)){
          this.mode='lost';this.reason='撞上障碍物';return;
        }
        if(Math.abs(this.position-row.safe)<.49){
          row.collected=true;this.coins++;this.flash=.35;
        }
      }
    }
    this.rows=this.rows.filter(r=>r.at-this.distance>-140);this.fill();
    if(this.elapsed>=DURATION-1e-8){this.elapsed=DURATION;this.mode='won'}
  }
}
