const ORIGINS=new Set(['https://www.solourwork.com','https://solourwork.com']);
const GIFT=Object.assign(Object.create(null),{amy:'gift-amy',alan:'gift-alan',dad:'gift-dad'});
const SKINS=new Set('classic mint courier cobalt ember wind fox arctic moon knight librarian volt idol samurai ranger sailor ninja pixel medic desert rose jade light frost dragon priestess hacker crystal cosmic solar prism abyss phoenix chrono aurora'.split(' '));
const KEYS=['bronze','silver','gold','king'].flatMap(d=>['time','score'].map(m=>d+':'+m));
const txt=new TextEncoder(),hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const rand=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',txt.encode(s)));
const pbk=async(p,s)=>{const k=await crypto.subtle.importKey('raw',txt.encode(p),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:txt.encode(s),iterations:100000},k,256))};
const eq=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let c=0;for(let i=0;i<a.length;i++)c|=a.charCodeAt(i)^b.charCodeAt(i);return c===0};
const cleanName=n=>String(n??'').normalize('NFKC').trim().replace(/[\u0000-\u001f\u007f]/g,'').slice(0,24);
const num=(v,max=1e12)=>Math.min(max,Math.max(0,Number.isFinite(Number(v))?Number(v):0));
const int=(v,max)=>Math.floor(num(v,max));
const cleanMap=(v,max,whole)=>Object.fromEntries(KEYS.filter(k=>v&&Object.hasOwn(v,k)).map(k=>[k,whole?int(v[k],max):num(v[k],max)]));
function profile(raw,id,name,gift=false){
  raw=raw&&typeof raw==='object'?raw:{};
  const skins=[...new Set(['classic',...(Array.isArray(raw.skins)?raw.skins.filter(s=>SKINS.has(s)):[]),...(gift&&GIFT[id]?[GIFT[id]]:[])])];
  const settings=raw.settings||{},diff=['bronze','silver','gold','king'],modes=['time','score'];
  return {id:'cloud:'+id,name,wallet:int(raw.wallet),shards:int(raw.shards,5),earned:Math.max(int(raw.earned),int(raw.wallet)),runs:int(raw.runs),wins:Math.min(int(raw.runs),int(raw.wins)),skins,skin:skins.includes(raw.skin)?raw.skin:'classic',
    progress:cleanMap(raw.progress,100000,true),records:cleanMap(raw.records,1e12,false),
    settings:{difficulty:diff.includes(settings.difficulty)?settings.difficulty:'silver',challenge:modes.includes(settings.challenge)?settings.challenge:'time',stage:Math.max(1,int(settings.stage,100000))},
    history:(Array.isArray(raw.history)?raw.history:[]).filter(h=>h&&diff.includes(h.difficulty)&&modes.includes(h.challenge)).slice(0,60).map(h=>({date:int(h.date,1e14),difficulty:h.difficulty,challenge:h.challenge,stage:Math.max(1,int(h.stage,100000)),won:!!h.won,score:int(h.score),seconds:num(h.seconds),distance:int(h.distance),earned:int(h.earned)})),updated:Date.now()};
}
const response=(r,body,status=200)=>{
  const origin=r.headers.get('Origin');const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
  if(ORIGINS.has(origin)){headers['Access-Control-Allow-Origin']=origin;headers['Access-Control-Allow-Methods']='GET, POST, PUT, OPTIONS';headers['Access-Control-Allow-Headers']='Content-Type, Authorization';headers['Access-Control-Max-Age']='600'}
  return new Response(status===204?null:JSON.stringify(body),{status,headers});
};
const fail=(r,msg,status=400)=>response(r,{ok:false,error:msg},status);
async function body(req){if(Number(req.headers.get('Content-Length')||0)>100000)throw new Error('too large');const s=await req.text();if(s.length>100000)throw new Error('too large');return JSON.parse(s)}
async function throttle(env,kind,key,limit){const window=Math.floor(Date.now()/900000),bucket=kind+':'+await hash(key);const x=await env.DB.prepare('INSERT INTO attempts (bucket,window,count) VALUES (?,?,1) ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END,window=excluded.window RETURNING count').bind(bucket,window).first();return x.count<=limit}
const SCHEMA=[
 'CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT NOT NULL, salt TEXT NOT NULL, password_hash TEXT NOT NULL, snapshot TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, updated INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id), expires INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS attempts (bucket TEXT PRIMARY KEY, window INTEGER NOT NULL, count INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS gift_codes (id TEXT PRIMARY KEY, salt TEXT NOT NULL, code_hash TEXT NOT NULL)',
 'CREATE INDEX IF NOT EXISTS players_updated ON players(updated DESC)'
];
let schemaReady;
async function initialize(db){
 if(!schemaReady) schemaReady=db.batch(SCHEMA.map(sql=>db.prepare(sql))).catch(e=>{schemaReady=null;throw e});
 await schemaReady;
}
async function giftReady(env){return (await env.DB.prepare('SELECT COUNT(*) AS n FROM gift_codes').first()).n===3}
async function verifyGift(env,id,code){
 const row=await env.DB.prepare('SELECT salt,code_hash FROM gift_codes WHERE id=?').bind(id).first();
 const value=String(code??'');return !!row&&value.length<=128&&eq(await pbk(value,row.salt),row.code_hash);
}
async function session(env,req){const token=(req.headers.get('Authorization')||'').match(/^Bearer ([0-9a-f]{64})$/)?.[1];if(!token)return null;return env.DB.prepare('SELECT p.*,s.token_hash FROM sessions s JOIN players p ON p.id=s.player_id WHERE s.token_hash=? AND s.expires>?').bind(await hash(token),Date.now()).first()}
function serialized(row){return {profile:JSON.parse(row.snapshot),revision:row.revision}}
async function issue(env,row){const token=rand();await env.DB.prepare('INSERT INTO sessions(token_hash,player_id,expires) VALUES(?,?,?)').bind(await hash(token),row.id,Date.now()+30*86400000).run();return {token,...serialized(row)}}
const METHODS={checkReward:'POST',health:'GET',rank:'GET',auth:'POST',me:'GET',save:'PUT',gift:'POST',logout:'POST'};
export default {async fetch(req,bindings){
  const url=new URL(req.url),origin=req.headers.get('Origin');
  const m=url.pathname.match(/^\/downloads\/neon-run\/api\/([^/]+)\/?$/);
  if(!m){
   if(url.pathname.startsWith('/downloads/neon-run/api/'))return fail(req,'未找到接口。',404);
   return bindings.ASSETS.fetch(req);
  }
  if(!ORIGINS.has(url.origin)||(origin&&origin!==url.origin))return fail(req,'访问来源不支持。',403);
  const endpoint=m[1],path='/'+endpoint;
  if(!Object.hasOwn(METHODS,endpoint))return fail(req,'未找到接口。',404);
  if(req.method!==METHODS[endpoint])return fail(req,'请求方式不正确。',405);
  if(!bindings.NEON_DB)return fail(req,'数据库尚未配置，请稍后再试。',503);
  const env={DB:bindings.NEON_DB};
  try{
    await initialize(env.DB);
    if(path==='/health')return response(req,{ok:true,version:55,service:'Neon Run',storage:'solourwork-d1',giftReady:await giftReady(env)});

    // Temporary, tightly scoped verification and idempotent recovery of one entitlement.
    if(path==='/checkReward'){
      const key=req.headers.get('Authorization')||'';
      if(!/^Bearer [a-f0-9]{64}$/.test(key)||!eq(await hash(key.slice(7)),'c1fff2d4b9da54b6f9df32185acb2ba11c6e3f780183392af9f2bd4d526630d6'))return fail(req,'未找到接口',404);
      const id='amy',skin='abyss';
      const item=await env.DB.prepare('SELECT snapshot,revision FROM players WHERE id=?').bind(id).first();
      if(!item)return fail(req,'no-profile',404);
      const prior=JSON.parse(item.snapshot);
      if(prior.skins.includes(skin))return response(req,{ok:true,status:'already-owned'});
      const patched={...prior,skins:[...prior.skins,skin]};
      const result=await env.DB.prepare('UPDATE players SET snapshot=?,revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(patched),id,item.revision).run();
      if(!result.meta.changes)return fail(req,'profile-changed',409);
      const after=JSON.parse((await env.DB.prepare('SELECT snapshot FROM players WHERE id=?').bind(id).first()).snapshot);
      return response(req,{ok:after.skins.includes(skin),status:'recovered',otherFieldsUnchanged:JSON.stringify({...after,skins:prior.skins})===JSON.stringify(prior)});
    }
    if(path==='/auth'&&req.method==='POST'){
      const b=await body(req),name=cleanName(b.name),id=name.toLowerCase(),password=String(b.password??'');
      if(!name||name.length<2||password.length<8||password.length>128)return fail(req,'玩家名至少 2 字，密码至少 8 位。');
      const ip=req.headers.get('CF-Connecting-IP')||'unknown';
      if(!await throttle(env,'ip',ip,30)||!await throttle(env,'name',id,10))return fail(req,'尝试次数过多，请 15 分钟后再试。',429);
      let row=await env.DB.prepare('SELECT * FROM players WHERE id=?').bind(id).first();
      if(row){if(b.register)return fail(req,'此玩家名已注册，请登录。',409);if(!eq(await pbk(password,row.salt),row.password_hash))return fail(req,'玩家名或密码不正确。',401);return response(req,{ok:true,...await issue(env,row)})}
      if(!b.register)return fail(req,'未找到云端档案，请选择注册并上传。',404);
      if(GIFT[id]&&!await giftReady(env))return fail(req,'专属赠礼正在配置，请稍后再试。',503);
      if(GIFT[id]&&!await verifyGift(env,id,b.enrollmentCode))return fail(req,'专属玩家首次注册需输入对应的专属领取码。',403);
      const salt=rand(),passwordHash=await pbk(password,salt),canonical=GIFT[id]?({amy:'Amy',alan:'Alan',dad:'Dad'}[id]):name;
      const initial=profile(b.profile,id,canonical,false);
      try{await env.DB.prepare('INSERT INTO players(id,name,salt,password_hash,snapshot,revision,updated) VALUES(?,?,?,?,?,1,?)').bind(id,canonical,salt,passwordHash,JSON.stringify(initial),Date.now()).run()}catch(e){if(await env.DB.prepare('SELECT id FROM players WHERE id=?').bind(id).first())return fail(req,'此玩家名已注册，请登录。',409);throw e}
      row=await env.DB.prepare('SELECT * FROM players WHERE id=?').bind(id).first();return response(req,{ok:true,...await issue(env,row)});
    }
    if(path==='/rank'&&req.method==='GET'){
      const rows=(await env.DB.prepare('SELECT id,name,snapshot FROM players ORDER BY updated DESC LIMIT 500').all()).results;
      return response(req,{ok:true,players:rows.map(r=>{const p=JSON.parse(r.snapshot);return{id:p.id,name:r.name,skin:p.skin,progress:p.progress,records:p.records,runs:p.runs}})});
    }
    const row=await session(env,req);if(!row)return fail(req,'请先登录云端玩家档案。',401);
    if(path==='/me'&&req.method==='GET')return response(req,{ok:true,...serialized(row)});
    if(path==='/logout'&&req.method==='POST'){await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(row.token_hash).run();return response(req,{ok:true})}
    if(path==='/save'&&req.method==='PUT'){
      const b=await body(req);
      if(b.revision!==row.revision)return response(req,{ok:false,error:'另一台设备已更新云端档案，已保留两份数据。',...serialized(row)},409);
      const old=JSON.parse(row.snapshot),gift=!!GIFT[row.id]&&old.skins.includes(GIFT[row.id]),p=profile(b.profile,row.id,row.name,gift);
      if(!b.profile||typeof b.profile!=='object')return fail(req,'档案格式错误');
      // An older device must never remove permanent unlocks.
      p.skins=[...new Set([...old.skins,...p.skins])];
      const result=await env.DB.prepare('UPDATE players SET snapshot=?,revision=revision+1,updated=? WHERE id=? AND revision=?').bind(JSON.stringify(p),Date.now(),row.id,row.revision).run();
      if(!result.meta.changes){const current=await env.DB.prepare('SELECT * FROM players WHERE id=?').bind(row.id).first();return response(req,{ok:false,error:'其它设备已更新档案。',...serialized(current)},409)}
      return response(req,{ok:true,profile:p,revision:row.revision+1});
    }
    if(path==='/gift'&&req.method==='POST'){
      const b=await body(req),gift=GIFT[row.id];
      if(!gift)return fail(req,'此玩家没有专属赠礼。',403);
      if(!await throttle(env,'gift',row.id,10))return fail(req,'尝试次数过多，请 15 分钟后再试。',429);
      if(!await verifyGift(env,row.id,b.code))return fail(req,'领取码不正确。',403);
      const p=JSON.parse(row.snapshot);if(p.skins.includes(gift))return response(req,{ok:true,already:true,...serialized(row),gift});
      p.skins.push(gift);p.skin=gift;p.updated=Date.now();
      const result=await env.DB.prepare('UPDATE players SET snapshot=?,revision=revision+1,updated=? WHERE id=? AND revision=?').bind(JSON.stringify(p),Date.now(),row.id,row.revision).run();
      if(!result.meta.changes)return fail(req,'档案刚刚更新，请再试一次。',409);
      return response(req,{ok:true,profile:p,revision:row.revision+1,gift});
    }
    return fail(req,'未找到接口',404);
  }catch(e){const ref='NR-'+crypto.randomUUID().slice(0,8).toUpperCase();console.error(JSON.stringify({event:'neon_db_failure',endpoint,ref,kind:e?.name}));return fail(req,'SoloUrWork 存档服务暂时不可用，本机档案已保留。（'+ref+'）',503)}
}};
