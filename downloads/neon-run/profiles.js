import {DIFFICULTIES,CHALLENGES,DEFAULT_SETTINGS,normalizeSettings,progressKey} from './engine.js?v=45';

export const SKINS=Object.freeze([
  {id:'classic',name:'专属跑者',desc:'你的经典卡通形象',price:0,img:'runner.webp',color:'#63ffe8'},
  {id:'mint',name:'青空飞行员',desc:'薄荷机能风',price:250,img:'skin-mint.webp',color:'#6affd7'},
  {id:'courier',name:'星轨快递员',desc:'星际珊瑚粉机能装',price:350,img:'skin-courier.webp',color:'#ff9bb6'},
  {id:'cobalt',name:'银翼疾客',desc:'冰蓝速度装',price:600,img:'skin-cobalt.webp',color:'#80bfff'},
  {id:'ember',name:'赤焰机师',desc:'赤红霓虹机械风',price:850,img:'skin-ember.webp',color:'#ff745e'},
  {id:'wind',name:'风铃法师',desc:'翠玉未来学院风',price:1000,img:'skin-wind.webp',color:'#74f5b8'},
  {id:'fox',name:'紫晶灵狐',desc:'霓虹幻想系',price:1200,img:'skin-fox.webp',color:'#e19aff'},
  {id:'arctic',name:'极地守望者',desc:'冰霜探索者装束',price:1500,img:'skin-arctic.webp',color:'#d0edfc'},
  {id:'moon',name:'月影疾客',desc:'暗紫月光机能装',price:1800,img:'skin-moon.webp',color:'#c1a4ff'},
  {id:'knight',name:'曜金学士',desc:'未来典藏款',price:2200,img:'skin-knight.webp',color:'#ffd47c'},
  {id:'librarian',name:'星辰馆长',desc:'星光典藏学者服',price:3000,img:'skin-librarian.webp',color:'#ffc3ef'}
]);
export const WORLDS=Object.freeze([
  {name:'霓虹中央大道',img:'city.webp',color:'#f16cdb',id:'neon'},
  {name:'悬轨未来都城',img:'world-rail.webp',color:'#52ebff',id:'rail'},
  {name:'琥珀日落城',img:'world-sunset.webp',color:'#ffb45f',id:'sunset'},
  {name:'深海光廊',img:'world-ocean.webp',color:'#60ffd6',id:'ocean'},
  {name:'星环空间站',img:'world-orbit.webp',color:'#be8cff',id:'orbit'}
]);
export const worldFor=stage=>WORLDS[(Math.max(1,Number(stage)||1)-1)%WORLDS.length];
export const skinFor=id=>SKINS.find(s=>s.id===id)||SKINS[0];
export const PROFILE_KEY='neon-run-profiles-v4';
const KEYS=Object.keys(DIFFICULTIES).flatMap(d=>Object.keys(CHALLENGES).map(m=>d+':'+m));
const num=(n,max=1e12)=>Math.min(max,Math.max(0,Number.isFinite(Number(n))?Number(n):0));
const integer=(n,max)=>Math.floor(num(n,max));
const cleanName=name=>String(name??'').trim().replace(/[\u0000-\u001f\u007f]/g,'').slice(0,24);
const newId=()=>globalThis.crypto?.randomUUID?.()||('p-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
const cleanMap=(m,max,whole=false)=>Object.fromEntries(KEYS.filter(k=>m&&Object.hasOwn(m,k)).map(k=>[k,whole?integer(m[k],max):num(m[k],max)]));
export function makeProfile(name,id=newId()){
  return {id,name:cleanName(name)||'默认玩家',wallet:0,earned:0,runs:0,wins:0,skins:['classic'],skin:'classic',progress:{},records:{},settings:{...DEFAULT_SETTINGS},history:[],updated:Date.now()};
}
export function sanitizeProfile(p){
  const out=makeProfile(p.name,String(p.id||newId()).slice(0,100));
  out.wallet=integer(p.wallet);out.earned=Math.max(out.wallet,integer(p.earned));out.runs=integer(p.runs);out.wins=Math.min(out.runs,integer(p.wins));
  out.skins=[...new Set(['classic',...(Array.isArray(p.skins)?p.skins.filter(k=>SKINS.some(s=>s.id===k)):[])])];
  out.skin=out.skins.includes(p.skin)?p.skin:'classic';
  out.progress=cleanMap(p.progress,100000,true);out.records=cleanMap(p.records,1e12);out.settings=normalizeSettings(p.settings);
  out.history=(Array.isArray(p.history)?p.history:[]).filter(h=>h&&typeof h==='object'&&Object.hasOwn(DIFFICULTIES,h.difficulty)&&Object.hasOwn(CHALLENGES,h.challenge)).slice(0,60).map(h=>({
    date:integer(h.date,1e14),difficulty:h.difficulty,challenge:h.challenge,stage:Math.max(1,integer(h.stage,100000)),won:!!h.won,score:integer(h.score),seconds:num(h.seconds),distance:integer(h.distance),earned:integer(h.earned)}));
  out.updated=integer(p.updated,1e14)||Date.now();
  return out;
}
export function initProfiles(storage){
  const read=(key,fallback)=>{try{const v=JSON.parse(storage.getItem(key));return v??fallback}catch{return fallback}};
  const data=read(PROFILE_KEY,null);
  if(data&&Array.isArray(data.profiles)&&data.profiles.length){
    const profiles=data.profiles.filter(p=>p&&typeof p==='object'&&typeof p.name==='string').map(sanitizeProfile).slice(0,100);
    if(profiles.length)return {profiles,active:profiles.some(p=>p.id===data.active)?data.active:profiles[0].id};
  }
  const p=makeProfile('默认玩家');
  p.progress=cleanMap(read('neon-run-progress-v3',{}),100000,true);
  p.records=cleanMap(read('neon-run-records-v3',{}),1e12);
  const old=Number(read('neon-run-best',0));
  if(Number.isFinite(old)&&old>0&&!p.records['silver:time'])p.records['silver:time']=old;
  p.settings=normalizeSettings(read('neon-run-settings-v3',DEFAULT_SETTINGS));
  return {active:p.id,profiles:[p]};
}
export function recordRun(p,r,at=Date.now()){
  const key=progressKey(r.settings),won=r.mode==='won',score=integer(r.score);
  p.records[key]=Math.max(num(p.records[key]),r.isTime?num(r.elapsed):score);
  if(won)p.progress[key]=Math.max(integer(p.progress[key])||1,r.settings.stage+1);
  // Wallet and competitive score are separate; spending never reduces leaderboard records.
  const earned=score+(won?50:0);p.wallet+=earned;p.earned+=earned;p.runs++;if(won)p.wins++;
  p.history.unshift({date:at,...r.settings,won,score,seconds:r.elapsed,distance:Math.round(r.distance*.1),earned});
  p.history=p.history.slice(0,60);p.updated=at;
  return earned;
}
export function buySkin(p,id){
  const s=SKINS.find(x=>x.id===id);if(!s)return {ok:false,reason:'没有此皮肤'};
  if(p.skins.includes(id)){p.skin=id;p.updated=Date.now();return {ok:true,reason:'已装备'};}
  if(p.wallet<s.price)return {ok:false,reason:'积分不足，还差 '+(s.price-p.wallet)+' 分'};
  p.wallet-=s.price;p.skins.push(id);p.skin=id;p.updated=Date.now();return {ok:true,reason:'兑换成功，已装备'};
}
export function ranking(profiles,difficulty,challenge){
  const key=difficulty+':'+challenge;
  return profiles.map(p=>({id:p.id,name:p.name,skin:p.skin,cleared:Math.max(0,integer(p.progress[key])-1),best:num(p.records[key]),runs:p.runs})).filter(p=>p.cleared||p.best>0).sort((a,b)=>b.cleared-a.cleared||b.best-a.best||a.name.localeCompare(b.name,'zh-CN'));
}
export function mergeProfiles(data,incoming){
  if(!incoming||incoming.format!=='neon-run-v4'||!Array.isArray(incoming.profiles))throw Error('请选择有效的霓虹疾跑档案备份。');
  let added=0,updated=0;
  for(const raw of incoming.profiles.slice(0,100)){
    if(!raw||typeof raw.name!=='string'||typeof raw.id!=='string')continue;
    const p=sanitizeProfile(raw);const existing=data.profiles.findIndex(x=>x.id===p.id);
    if(existing===-1&&data.profiles.length<100){data.profiles.push(p);added++}
    else if(existing>=0&&p.updated>data.profiles[existing].updated){data.profiles[existing]=p;updated++}
  }
  return {added,updated};
}
