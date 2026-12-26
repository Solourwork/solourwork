// Playback only: all three recordings are original generated game audio assets.
// The selected rank determines the run speed and matching music tempo.
export const TEMPO_RATES = Object.freeze([.78,.90,1,1.16,1.33]);
const ASSETS={music:'./neon-bgm.mp3',won:'./neon-success.mp3',lost:'./neon-failure.mp3'};
const getMuted=()=>{try{return localStorage.getItem('neon-run-muted')==='1'}catch{return false}};
const saveMuted=value=>{try{localStorage.setItem('neon-run-muted',value?'1':'0')}catch{}};

export class GameAudio {
  constructor(){
    this.muted=getMuted();this.mode='ready';this.level=2;this.rate=1;
    this.context=null;this.master=null;this.music=null;this.cue=null;
    this.buffers={};this.loading=null;this.pending=null;this.round=0;
    // Fetch the small assets immediately, but do not start sound before a user gesture.
    this.bytes=Object.fromEntries(Object.entries(ASSETS).map(([key,url])=>[
      key,fetch(url).then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer()}).catch(()=>null)
    ]));
  }
  prepare(){
    try{
      if(!this.context){
        const AudioContextClass=window.AudioContext||window.webkitAudioContext;
        if(!AudioContextClass)return;
        this.context=new AudioContextClass();
        this.master=this.context.createGain();
        this.master.gain.value=this.muted?0:1;
        this.master.connect(this.context.destination);
      }
      // Call resume synchronously from a user interaction to satisfy autoplay rules.
      this.context.resume().catch(()=>{});
      if(!this.loading){
        const ctx=this.context;
        this.loading=Promise.all(Object.keys(ASSETS).map(async key=>{
          try{
            const data=await this.bytes[key];if(!data)return;
            this.buffers[key]=await ctx.decodeAudioData(data.slice(0));
          }catch{}
        })).then(()=>this.sync());
      }
    }catch{}
  }
  setLevel(level){
    this.level=Math.max(0,Math.min(TEMPO_RATES.length-1,level));
    this.setRate(TEMPO_RATES[this.level]);
  }
  setSpeed(km){this.setRate(Math.max(.72,Math.min(1.44,.64+km*.006)));}
  setRate(value){
    this.rate=value;
    if(this.music&&this.context){
      const rate=this.music.source.playbackRate,t=this.context.currentTime;
      rate.cancelScheduledValues(t);rate.setTargetAtTime(this.rate,t,.065);
    }
  }
  setMuted(muted){
    this.muted=!!muted;saveMuted(this.muted);
    if(this.context&&this.master){
      this.master.gain.cancelScheduledValues(this.context.currentTime);
      this.master.gain.setTargetAtTime(this.muted?0:1,this.context.currentTime,.025);
    }
    if(!this.muted&&this.mode==='running'){this.prepare();this.sync()}
    return this.muted;
  }
  _stop(channel){
    const node=this[channel];this[channel]=null;
    if(!node)return;
    try{node.source.stop();node.source.disconnect();node.gain.disconnect()}catch{}
  }
  _play(key,channel,loop,level){
    if(!this.context||!this.master||!this.buffers[key])return;
    const ctx=this.context,source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=this.buffers[key];source.loop=loop;
    source.playbackRate.value=loop?this.rate:1;
    gain.gain.value=level;source.connect(gain);gain.connect(this.master);
    const node={source,gain};this[channel]=node;
    source.onended=()=>{if(this[channel]===node)this[channel]=null;try{source.disconnect();gain.disconnect()}catch{}};
    source.start();
  }
  sync(){
    if(!this.context)return;
    if(this.mode==='running'&&!this.music&&this.buffers.music){this._play('music','music',true,.67)}
    if((this.mode==='won'||this.mode==='lost')&&this.pending===this.mode&&this.buffers[this.mode]){
      this.pending=null;this._play(this.mode,'cue',false,.85);
    }
  }
  start(level=2,km=null){
    this.round++;this.mode='running';this.pending=null;
    this._stop('music');this._stop('cue');this.setLevel(level);if(km!==null)this.setSpeed(km);
    this.prepare();this.sync();
  }
  pause(){
    if(this.mode!=='running')return;
    this.mode='paused';
    // Suspend keeps the playback cursor and instantaneous tempo in place.
    if(this.context)this.context.suspend().catch(()=>{});
  }
  resume(){
    if(this.mode!=='paused')return;
    this.mode='running';this.prepare();this.sync();
  }
  finish(outcome){
    if(outcome!=='won'&&outcome!=='lost')return;
    if(this.mode===outcome)return;
    this.mode=outcome;this.pending=outcome;
    this._stop('music');this._stop('cue');this.sync();
  }
  home(){
    this.mode='ready';this.pending=null;
    this._stop('music');this._stop('cue');
  }
}
