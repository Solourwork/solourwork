// All five music themes and both result cues use original generated recordings.
// Adjacent levels select a different theme; later cycles vary entry point and tempo.
export const THEMES=Object.freeze([
  {key:'neon',name:'霓虹夜跑',url:'./neon-bgm.mp3'},
  {key:'rail',name:'悬轨脉冲',url:'./bgm-rail.mp3'},
  {key:'sunset',name:'日落疾风',url:'./bgm-sunset.mp3'},
  {key:'ocean',name:'深海律动',url:'./bgm-ocean.mp3'},
  {key:'orbit',name:'星环跃迁',url:'./bgm-orbit.mp3'}
]);
export const themeFor=stage=>THEMES[(Math.max(1,Math.floor(Number(stage)||1))-1)%THEMES.length];
export const TEMPO_RATES=Object.freeze([.78,.90,1,1.16,1.33]);
const MUSIC_GAINS=Object.freeze({neon:.67,rail:.53,sunset:.72,ocean:1,orbit:.63});
const ASSETS=Object.freeze({...Object.fromEntries(THEMES.map(x=>[x.key,x.url])),won:'./neon-success.mp3',lost:'./neon-failure.mp3'});
const getMuted=()=>{try{return localStorage.getItem('neon-run-muted')==='1'}catch{return false}};
const saveMuted=value=>{try{localStorage.setItem('neon-run-muted',value?'1':'0')}catch{}};

export class GameAudio {
  constructor(){
    this.muted=getMuted();this.mode='ready';this.level=2;this.rate=1;this.stage=1;this.theme=themeFor(1).key;
    this.context=null;this.master=null;this.music=null;this.cue=null;
    this.buffers={};this.bytes={};this.decodeJobs={};this.pending=null;this.round=0;
    this.fetchAsset('won');this.fetchAsset('lost');
  }
  fetchAsset(key){
    if(!ASSETS[key])return Promise.resolve(null);
    if(!this.bytes[key])this.bytes[key]=fetch(ASSETS[key]).then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer()}).catch(()=>null);
    return this.bytes[key];
  }
  warmStage(stage){
    // Fetch only current and next theme, not all albums at once during the run.
    this.fetchAsset(themeFor(stage).key);this.fetchAsset(themeFor(stage+1).key);
  }
  load(key){
    if(!this.context||this.buffers[key])return Promise.resolve(this.buffers[key]);
    if(!this.decodeJobs[key]){
      const ctx=this.context;
      this.decodeJobs[key]=this.fetchAsset(key).then(async data=>{
        if(data)try{this.buffers[key]=await ctx.decodeAudioData(data.slice(0))}catch{}
        return this.buffers[key];
      }).then(buffer=>{this.sync();return buffer});
    }
    return this.decodeJobs[key];
  }
  prepare(){
    try{
      if(!this.context){
        const AudioContextClass=window.AudioContext||window.webkitAudioContext;
        if(!AudioContextClass)return;
        this.context=new AudioContextClass();this.master=this.context.createGain();
        this.master.gain.value=this.muted?0:1;this.master.connect(this.context.destination);
      }
      this.context.resume().catch(()=>{});
      this.load(this.theme);this.load('won');this.load('lost');
    }catch{}
  }
  get cycle(){return Math.floor((this.stage-1)/THEMES.length)}
  setLevel(level){this.level=Math.max(0,Math.min(TEMPO_RATES.length-1,level));this.setRate(TEMPO_RATES[this.level])}
  setSpeed(km){const variation=1+((this.cycle%5)-2)*.017*(this.cycle>0?1:0);this.setRate(Math.max(.72,Math.min(1.44,(.64+km*.006)*variation)))}
  setRate(value){
    this.rate=value;
    if(this.music&&this.context){const param=this.music.source.playbackRate,t=this.context.currentTime;param.cancelScheduledValues(t);param.setTargetAtTime(value,t,.065)}
  }
  setMuted(muted){
    this.muted=!!muted;saveMuted(this.muted);
    if(this.context&&this.master){const t=this.context.currentTime;this.master.gain.cancelScheduledValues(t);this.master.gain.setTargetAtTime(this.muted?0:1,t,.025)}
    if(!this.muted&&this.mode==='running'){this.prepare();this.sync()}
    return this.muted;
  }
  _stop(channel){
    const node=this[channel];this[channel]=null;if(!node)return;
    try{node.source.stop();node.source.disconnect();node.gain.disconnect()}catch{}
  }
  _play(key,channel,loop,level){
    if(!this.context||!this.master||!this.buffers[key])return;
    const ctx=this.context,source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=this.buffers[key];source.loop=loop;source.playbackRate.value=loop?this.rate:1;
    gain.gain.value=level;source.connect(gain);gain.connect(this.master);
    const node={source,gain};this[channel]=node;
    source.onended=()=>{if(this[channel]===node)this[channel]=null;try{source.disconnect();gain.disconnect()}catch{}};
    const offset=loop?(this.cycle*5.75)%Math.max(.1,source.buffer.duration):0;source.start(0,offset);
  }
  sync(){
    if(!this.context)return;
    if(this.mode==='running'&&!this.music&&this.buffers[this.theme])this._play(this.theme,'music',true,MUSIC_GAINS[this.theme]||.67);
    if((this.mode==='won'||this.mode==='lost')&&this.pending===this.mode&&this.buffers[this.mode]){
      this.pending=null;this._play(this.mode,'cue',false,.85);
    }
  }
  start(level=2,km=null,stage=1){
    this.round++;this.mode='running';this.pending=null;this.stage=Math.max(1,Math.floor(Number(stage)||1));this.theme=themeFor(this.stage).key;
    this._stop('music');this._stop('cue');this.setLevel(level);if(km!==null)this.setSpeed(km);
    this.prepare();this.sync();
  }
  pause(){if(this.mode!=='running')return;this.mode='paused';if(this.context)this.context.suspend().catch(()=>{})}
  resume(){if(this.mode!=='paused')return;this.mode='running';this.prepare();this.sync()}
  finish(outcome){if(outcome!=='won'&&outcome!=='lost'||this.mode===outcome)return;this.mode=outcome;this.pending=outcome;this._stop('music');this._stop('cue');this.sync()}
  home(){this.mode='ready';this.pending=null;this._stop('music');this._stop('cue')}
}
