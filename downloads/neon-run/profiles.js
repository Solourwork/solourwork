import {DIFFICULTIES,CHALLENGES,DEFAULT_SETTINGS,normalizeSettings,progressKey} from './engine.js?v=52';

export const SKIN_TIERS=Object.freeze(['普通','精良','稀有','史诗','传说','神话']);
export const BOX_COST=10000,SHARDS_NEEDED=5;
const tierFor=price=>price<=1000?'普通':price<=7000?'精良':price<=15000?'稀有':price<=32000?'史诗':'传说';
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
  {id:'librarian',name:'星辰馆长',desc:'星光典藏学者服',price:3000,img:'skin-librarian.webp',color:'#ffc3ef'},
  {"id":"volt","name":"闪电滑行者","desc":"明黄电能街头风","price":3200,"img":"skin-volt.webp","color":"#ffce50"},
  {"id":"idol","name":"樱色偶像","desc":"甜酷樱花舞台风","price":3800,"img":"skin-idol.webp","color":"#ff86b7"},
  {"id":"samurai","name":"碧刃旅人","desc":"东方未来武士风","price":4500,"img":"skin-samurai.webp","color":"#48c8bf"},
  {"id":"ranger","name":"森野寻光者","desc":"自然探险机能风","price":5200,"img":"skin-ranger.webp","color":"#a7cf79"},
  {"id":"sailor","name":"蓝海航行者","desc":"蓝白海洋学院风","price":6000,"img":"skin-sailor.webp","color":"#75c8ff"},
  {"id":"ninja","name":"赤影忍者","desc":"暗红热血漫画风","price":7000,"img":"skin-ninja.webp","color":"#ef5360"},
  {"id":"pixel","name":"像素机修师","desc":"街机复古数字风","price":8200,"img":"skin-pixel.webp","color":"#c884ff"},
  {"id":"medic","name":"白曜医师","desc":"白蓝未来科技风","price":9600,"img":"skin-medic.webp","color":"#a5f6ff"},
  {"id":"desert","name":"沙海探索者","desc":"橙金荒漠冒险风","price":11000,"img":"skin-desert.webp","color":"#ffb777"},
  {"id":"rose","name":"绯玫魔女","desc":"哥特蔷薇幻想风","price":13000,"img":"skin-rose.webp","color":"#f196ad"},
  {"id":"jade","name":"翠玉武者","desc":"东方翡翠侠客风","price":15000,"img":"skin-jade.webp","color":"#8ef6ab"},
  {"id":"light","name":"圣光骑士","desc":"金白圣殿铠甲","price":17500,"img":"skin-light.webp","color":"#ffdb93"},
  {"id":"frost","name":"霜月女帝","desc":"极光冰晶典藏","price":20000,"img":"skin-frost.webp","color":"#b9ecff"},
  {"id":"dragon","name":"赤龙战皇","desc":"赤焰龙纹重甲","price":23000,"img":"skin-dragon.webp","color":"#ff7370"},
  {"id":"priestess","name":"天穹祭司","desc":"星海神谕礼装","price":27000,"img":"skin-priestess.webp","color":"#81a9ff"},
  {"id":"hacker","name":"幻码骇客","desc":"荧光全息赛博风","price":32000,"img":"skin-hacker.webp","color":"#78ffab"},
  {"id":"crystal","name":"紫晶君主","desc":"梦幻紫晶王座","price":38000,"img":"skin-crystal.webp","color":"#cb91ff"},
  {"id":"cosmic","name":"虚空学者","desc":"深空星云秘术","price":45000,"img":"skin-cosmic.webp","color":"#a99cff"},
  {"id":"solar","name":"曜阳帝君","desc":"黄金太阳战甲","price":55000,"img":"skin-solar.webp","color":"#ffce60"},
  {"id":"prism","name":"棱镜神使","desc":"七彩光谱神装","price":70000,"img":"skin-prism.webp","color":"#ffc3fb"},
  {"id":"abyss","name":"深渊星冕","desc":"宇宙深渊王冠","price":0,"img":"skin-abyss.webp","color":"#bc8fff","box":true},
  {"id":"phoenix","name":"涅槃凤皇","desc":"赤金光焰羽铠","price":0,"img":"skin-phoenix.webp","color":"#ffae55","box":true},
  {"id":"chrono","name":"时序主宰","desc":"时空流转神装","price":0,"img":"skin-chrono.webp","color":"#8ff8ff","box":true},
  {"id":"aurora","name":"极光龙姬","desc":"幻彩龙族神裔","price":0,"img":"skin-aurora.webp","color":"#a7f5d6","box":true},
  {id:'gift-amy',name:'星梦兔骑',desc:'Amy 专属 · 星河探险少女',price:0,img:'skin-gift-amy.webp',color:'#ff84cf',gift:'amy'},
  {id:'gift-alan',name:'雷霆机甲飞行员',desc:'Alan 专属 · 星际机甲英雄',price:0,img:'skin-gift-alan.webp',color:'#68abff',gift:'alan'},
  {id:'gift-dad',name:'暗金时空旅者',desc:'Dad 专属 · 黑金未来探险家',price:0,img:'skin-gift-dad.webp',color:'#ffcc77',gift:'dad'}
].map(x=>Object.freeze({...x,img:x.img+'?v=52',tier:x.box||x.gift?'神话':tierFor(x.price)})));
export const BOX_SKINS=Object.freeze(SKINS.filter(s=>s.box));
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
  return {id,name:cleanName(name)||'默认玩家',wallet:0,shards:0,earned:0,runs:0,wins:0,skins:['classic'],skin:'classic',progress:{},records:{},settings:{...DEFAULT_SETTINGS},history:[],updated:Date.now()};
}
export function sanitizeProfile(p){
  const out=makeProfile(p.name,String(p.id||newId()).slice(0,100));
  out.wallet=integer(p.wallet);out.shards=integer(p.shards,SHARDS_NEEDED);out.earned=Math.max(out.wallet,integer(p.earned));out.runs=integer(p.runs);out.wins=Math.min(out.runs,integer(p.wins));
  out.skins=[...new Set(['classic',...(Array.isArray(p.skins)?p.skins.filter(k=>SKINS.some(s=>s.id===k&&(!s.gift||String(p.id)==='cloud:'+s.gift))):[])])];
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
  if(s.gift)return {ok:false,reason:'专属赠礼需在云端验证领取码'};
  if(s.box)return {ok:false,reason:'神话皮肤只能通过碎片合成获得'};
  if(p.wallet<s.price)return {ok:false,reason:'积分不足，还差 '+(s.price-p.wallet)+' 分'};
  p.wallet-=s.price;p.skins.push(id);p.skin=id;p.updated=Date.now();return {ok:true,reason:'兑换成功，已装备'};
}
export function drawShard(p){
  if(BOX_SKINS.every(s=>p.skins.includes(s.id)))return {ok:false,reason:'已集齐全部神话皮肤'};
  if(p.shards>=SHARDS_NEEDED)return {ok:false,reason:'碎片已集满，请先合成'};
  if(p.wallet<BOX_COST)return {ok:false,reason:'积分不足，还差 '+(BOX_COST-p.wallet)+' 分'};
  p.wallet-=BOX_COST;p.shards++;p.updated=Date.now();
  return {ok:true,reason:'获得 1 枚星核碎片 '+p.shards+'/'+SHARDS_NEEDED};
}
export function fuseSkin(p,random=Math.random){
  const eligible=BOX_SKINS.filter(s=>!p.skins.includes(s.id));
  if(!eligible.length)return {ok:false,reason:'已集齐全部神话皮肤'};
  if(p.shards<SHARDS_NEEDED)return {ok:false,reason:'需要 5 枚星核碎片'};
  const skin=eligible[Math.min(eligible.length-1,Math.max(0,Math.floor(random()*eligible.length)))];
  p.shards-=SHARDS_NEEDED;p.skins.push(skin.id);p.skin=skin.id;p.updated=Date.now();
  return {ok:true,skin,reason:'神话皮肤 '+skin.name+' 已合成并装备！'};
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
