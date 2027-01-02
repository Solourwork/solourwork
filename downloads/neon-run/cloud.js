import {sanitizeProfile,BOX_COST,skinFor} from './profiles.js?v=57';
export const CLOUD_ORIGIN=(globalThis.location?.origin || 'https://www.solourwork.com')+'/downloads/neon-run/api';
const KEY='neon-run-cloud-v1';
const fingerprint=p=>JSON.stringify(p);
// The last acknowledged profile is the common ancestor, not necessarily the most
// recent copy. Ignore server timestamps, which change even on identical saves.
function equivalent(a,b){
  const clean=({updated,skins,...rest})=>({...rest,skins:[...skins].sort()});
  return fingerprint(clean(a))===fingerprint(clean(b));
}
function reconcile(baseline,local,remote){
  if(!baseline)return null;
  let base;
  try{base=sanitizeProfile(JSON.parse(baseline))}catch{return null}
  if([base,remote].some(p=>p.id!==local.id||p.name!==local.name))return null;
  if(equivalent(local,remote)||equivalent(local,base))return remote;
  if(equivalent(remote,base))return local;
  if(!base.skins.every(k=>remote.skins.includes(k)&&local.skins.includes(k)))return null;
  const maxMap=(a,b)=>Object.fromEntries([...new Set([...Object.keys(a),...Object.keys(b)])].map(k=>[k,Math.max(a[k]||0,b[k]||0)]));
  const merged={...remote,skins:[...new Set([...remote.skins,...local.skins])],
    skin:local.skin!==base.skin?local.skin:remote.skin,
    settings:fingerprint(local.settings)===fingerprint(base.settings)?remote.settings:local.settings,
    records:maxMap(remote.records,local.records),progress:maxMap(remote.progress,local.progress)};
  // Combine only provably distinct runs. The local history is capped at 60.
  const runs=({runs,wins,earned,history})=>({runs,wins,earned,history});
  const matches=(a,b)=>fingerprint(runs(a))===fingerprint(runs(b));
  if(matches(base,remote))Object.assign(merged,runs(local));
  else if(!matches(base,local)&&!matches(remote,local)){
    const added=p=>{
      const n=p.runs-base.runs;
      if(n<0||n>p.history.length)return null;
      const extra=p.history.slice(0,n);
      if(fingerprint(p.history.slice(n))!==fingerprint(base.history.slice(0,60-n))||
         p.earned!==base.earned+extra.reduce((s,r)=>s+r.earned,0)||
         p.wins!==base.wins+extra.filter(r=>r.won).length)return null;
      return extra;
    };
    const a=added(local),b=added(remote);
    if(!a||!b)return null;
    const unique=new Map();
    for(const run of [...a,...b]){
      if(!run.date||(unique.has(run.date)&&fingerprint(unique.get(run.date))!==fingerprint(run)))return null;
      unique.set(run.date,run);
    }
    const extra=[...unique.values()].sort((a,b)=>b.date-a.date);
    merged.history=[...extra,...base.history].slice(0,60);
    merged.runs=base.runs+extra.length;merged.wins=base.wins+extra.filter(r=>r.won).length;
    merged.earned=base.earned+extra.reduce((s,r)=>s+r.earned,0);
  }
  // Each shard slot can be purchased once per cycle. Never use the larger
  // shard count if a fusion could have consumed slots on the other copy.
  const spent=p=>base.wallet+(p.earned-base.earned)-p.wallet;
  const unchanged=p=>p.shards===base.shards&&spent(p)===0;
  const drawsOnly=p=>p.shards>=base.shards&&spent(p)===(p.shards-base.shards)*BOX_COST;
  if(local.earned<base.earned||remote.earned<base.earned||spent(local)<0||spent(remote)<0)return null;
  // If just one copy has non-draw purchases, keep those expenses and add
  // only previously unpaid slots. A possible completed cycle is a hard stop.
  const combineDraws=(draws,other)=>{
    if(other.shards<base.shards)return null;
    const otherDrawCost=(other.shards-base.shards)*BOX_COST;
    if(spent(other)<otherDrawCost||
       (spent(other)>=otherDrawCost+5*BOX_COST&&other.skins.some(k=>skinFor(k).box&&!base.skins.includes(k))))return null;
    const extra=Math.max(0,draws.shards-other.shards);
    return {...other,shards:other.shards+extra,wallet:other.wallet-extra*BOX_COST};
  };
  let ledger;
  if(unchanged(remote))ledger=local;
  else if(unchanged(local))ledger=remote;
  else if(drawsOnly(local)&&drawsOnly(remote))ledger=local.shards>remote.shards?local:remote;
  else if(drawsOnly(local))ledger=combineDraws(local,remote);
  else if(drawsOnly(remote))ledger=combineDraws(remote,local);
  else if(matches(local,remote)&&local.wallet===remote.wallet&&local.shards===remote.shards&&
          fingerprint([...local.skins].sort())===fingerprint([...remote.skins].sort()))ledger=remote;
  else return null;
  // Newly paid skins must be accounted for by the selected spending history.
  if(!ledger||merged.skins.some(k=>skinFor(k).price>0&&!ledger.skins.includes(k)))return null;
  merged.wallet=base.wallet+merged.earned-base.earned-spent(ledger);
  merged.shards=ledger.shards;
  if(merged.wallet<0||merged.wallet>1e12||merged.earned>1e12)return null;
  return sanitizeProfile({...merged,updated:Date.now()});
}
export function createCloud({data,storage,persist,onStatus,onChanged,canApply=()=>true}){
  let accounts={};try{accounts=JSON.parse(storage.getItem(KEY))||{}}catch{}
  let busy=false,paused=false,timer=null,rank=[],rankReady=false;
  let status='未登录 · 本机档案';
  const active=()=>data.profiles.find(p=>p.id===data.active)||data.profiles[0];
  const entry=()=>accounts[active().id];
  const write=()=>{try{storage.setItem(KEY,JSON.stringify(accounts));return true}catch{return false}};
  const report=(text)=>{status=text;onStatus?.(text)};
  const current=()=>entry()?status:'未登录 · 本机档案';
  function setStatus(){if(!entry())report('未登录 · 本机档案');else if(entry().expired)report('登录已过期 · 请重新登录');else if(entry().conflict)report(conflictText());else if(entry().pending)report('待同步 · 数据已保存本机');else report('云端已连接')}
  async function request(path,{method='GET',body,token}={}){
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);
    try{
      const res=await fetch(CLOUD_ORIGIN+path,{method,keepalive:path==='/save',mode:'same-origin',credentials:'omit',cache:'no-store',headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:controller.signal});
      if(!/application\/json/i.test(res.headers.get('Content-Type')||''))throw Error('云端接口暂未就绪，请刷新游戏后再试。本机档案已保留。');
      const payload=await res.json();if(!res.ok||!payload.ok){let e=new Error(payload.error||'云端连接失败');e.status=res.status;e.payload=payload;throw e}return payload;
    }catch(e){
      if(e?.name==='AbortError'||e instanceof TypeError)throw Error('云端连接超时或网络中断，请稍后重试；若注册已成功，请直接登录。本机档案不会丢失。');
      throw e;
    }finally{clearTimeout(timeout)}
  }
  const locate=id=>data.profiles.find(p=>p.id===id);
  function stash(p,label='本地备份'){
    // Preserve a conflicting copy rather than silently replace unsynced runs.
    const backup=sanitizeProfile({...p,id:crypto.randomUUID(),name:(p.name.slice(0,16)+'（'+label+'）').slice(0,24)});data.profiles.push(backup);
  }
  function adopt(payload,localCandidate=null){
    const p=sanitizeProfile(payload.profile),old=locate(p.id),oldEntry=accounts[p.id];
    if(old&&(!oldEntry||oldEntry.pending)&&fingerprint(old)!==fingerprint(p))stash(old);
    if(old){data.profiles[data.profiles.indexOf(old)]=p}else if(localCandidate&&localCandidate.id!==p.id){
      // On new registration, server has already copied the local data into the new identity.
      if(localCandidate.wallet!==p.wallet||localCandidate.runs!==p.runs||localCandidate.earned!==p.earned||localCandidate.skins.some(s=>!p.skins.includes(s)))stash(localCandidate);
      data.profiles[data.profiles.indexOf(localCandidate)]=p;
    }else data.profiles.push(p);
    data.active=p.id;accounts[p.id]={token:payload.token||oldEntry?.token,revision:payload.revision,baseline:fingerprint(p),pending:false,conflict:false};
    const sessionSaved=write(),saved=persist()&&sessionSaved;report(saved?'云端已同步':'云端已保存 · 本机空间不足');onChanged?.();return p;
  }
  async function auth(name,password,register=false,enrollmentCode=''){
    if(busy)throw Error('正在同步，请稍后');
    paused=true;
    try{
      const local=register?data.profiles.find(p=>!p.id.startsWith('cloud:')&&p.name.toLowerCase()===name.trim().normalize('NFKC').toLowerCase()):null;
      const payload=await request('/auth',{method:'POST',body:{name,password,register,enrollmentCode,...(local?{profile:local}:{})}});
      const id=payload.profile.id,prior=accounts[id],existing=locate(id);
      if(existing&&prior&&(prior.pending||prior.conflict)){
        prior.token=payload.token;prior.expired=false;prior.conflict=true;prior.pending=true;
        data.active=id;write();persist();paused=false;
        await sync(id);onChanged?.();return locate(id);
      }
      return adopt(payload,local);
    }finally{paused=false}
  }
  function change(){
    const p=active(),e=entry();if(paused||!e||e.expired)return;
    if(fingerprint(p)!==e.baseline){e.pending=true;write();if(!e.conflict)report('待同步 · 正在上传');clearTimeout(timer);timer=setTimeout(()=>sync(p.id),350)}else setStatus();
  }
  const conflicts=new Map();
  function conflictText(id=data.active){
    const remote=conflicts.get(id),p=locate(id);
    if(accounts[id]?.expired)return '登录已过期，碎片已留在本机。请重新登录原档案。';
    if(!remote||!p)return '本机和云端的进度需要核对，请在玩家档案中点「立即同步」。';
    const info=x=>x.shards+'/5 碎片、'+x.wallet.toLocaleString('zh-CN')+' 分';
    return '本机 '+info(p)+'，云端 '+info(remote)+'。无法安全合并，已保留两份进度。请在玩家档案中核对。';
  }
  function rememberConflict(id,e,raw){
    e.conflict=true;e.pending=true;
    if(raw?.id===id){
      const remote=sanitizeProfile(raw);conflicts.set(id,remote);
      const p=locate(id),extra=remote.skins.filter(k=>!p.skins.includes(k));
      if(extra.length){p.skins.push(...extra);persist()}
    }
    write();if(data.active===id)report(conflictText(id));
  }
  async function sync(id=data.active){
    if(busy||paused)return false;
    const e=accounts[id],p=locate(id);if(!e||!p||e.expired)return false;
    if(!e.conflict&&!e.pending&&fingerprint(p)===e.baseline){if(id===data.active)report('云端已同步');return true}
    const copy=()=>JSON.parse(fingerprint(p));
    let snap=copy();
    busy=true;if(data.active===id)report(e.conflict?'正在核对本机和云端…':'同步中…');
    const send=()=>request('/save',{method:'PUT',token:e.token,body:{revision:e.revision,profile:snap}});
    try{
      let payload,latest;
      if(e.conflict)latest=await request('/me',{token:e.token});
      else try{payload=await send()}catch(err){
        if(err.status!==409||!err.payload?.profile)throw err;
        latest=err.payload;
      }
      if(accounts[id]!==e||locate(id)!==p)return false;
      if(latest){
        if(latest.profile?.id!==id||!Number.isSafeInteger(latest.revision)||latest.revision<e.revision)throw Error('档案版本失效');
        const remote=sanitizeProfile(latest.profile),local=sanitizeProfile(p);
        const merged=reconcile(e.baseline,local,remote);
        if(!merged||!canApply()||id!==data.active){rememberConflict(id,e,remote);return false}
        const changed=!equivalent(local,merged);
        if(changed){
          // Preserve both originals before replacing any fields. Never store a session token here.
          try{storage.setItem('neon-run-recovery-v1:'+id,JSON.stringify({local,remote,at:Date.now()}))}
          catch{if(id===data.active)report('本机空间不足，未合并。请先导出档案。');return false}
          Object.assign(p,merged);
          if(!persist()){Object.assign(p,local);report('本机空间不足，未合并。请先导出档案。');return false}
        }
        e.revision=latest.revision;e.baseline=fingerprint(remote);e.conflict=false;
        e.pending=!equivalent(p,remote);conflicts.delete(id);
        if(!e.pending)e.baseline=fingerprint(p);
        write();
        if(changed){paused=true;try{onChanged?.()}finally{paused=false}}
        snap=copy();
        if(!e.pending&&equivalent(p,remote)){e.baseline=fingerprint(p);write();report('云端已同步');return true}
        e.pending=true;write();
        // One compare-and-swap retry only. A further writer must be checked again.
        payload=await send();
      }
      if(accounts[id]!==e||locate(id)!==p)return false;
      const gained=payload.profile.skins.filter(k=>!p.skins.includes(k));
      if(gained.length){p.skins.push(...gained);snap.skins.push(...gained);persist()}
      e.revision=payload.revision;e.baseline=fingerprint(snap);e.conflict=false;conflicts.delete(id);
      e.pending=fingerprint(p)!==e.baseline;write();
      if(data.active===id)report(e.pending?'还有更新待同步':'云端已同步');
      return !e.pending;
    }catch(err){
      e.pending=true;
      if(err.status===409){rememberConflict(id,e,err.payload?.profile);return false}
      if(err.status===401){e.expired=true;report('云端登录已过期 · 本机进度已保留')}else report('云端暂不可用 · 本机进度已保留');
      write();return false;
    }finally{busy=false;const next=Object.keys(accounts).find(k=>accounts[k].pending&&!accounts[k].conflict&&!accounts[k].expired&&(k!==id||fingerprint(locate(id))!==fingerprint(snap)));if(next)timer=setTimeout(()=>sync(next),500)}
  }
  async function refresh(){
    const id=data.active,e=entry();if(!e||busy||paused)return false;
    if(e.conflict||e.pending)return sync();
    try{
      const payload=await request('/me',{token:e.token});
      if(data.active!==id||accounts[id]!==e||!canApply()||busy||paused||e.pending||payload.revision<e.revision)return false;
      if(payload.revision!==e.revision||payload.profile.skins.some(k=>!active().skins.includes(k))){paused=true;try{adopt({...payload,token:e.token})}finally{paused=false}}
      else report('云端已同步');return true;
    }catch(err){if(err.status===401){e.expired=true;write()}report(err.status===401?'登录已过期，请重新登录':'云端暂不可用 · 本机档案保留');return false}
  }
  async function useCloud(){
    if(busy||paused||!entry())throw Error('请等待同步结束后再试。');
    const p=active(),e=entry();paused=true;
    try{
      const payload=await request('/me',{token:e.token}),r=payload.profile;
      if(active()!==p||entry()!==e||r?.id!==p.id||!canApply())throw Error('档案状态已变，请重试。');
      if(e.pending||e.conflict){
        if(!window.confirm('本机有 '+p.shards+'/5 枚碎片、'+p.wallet+' 分，云端有 '+r.shards+'/5 枚碎片、'+r.wallet+' 分。切换后，本机进度仅保留在独立备份中，不会合并。确定改用云端档案吗？'))return false;
        if(data.profiles.length>=100)throw Error('本机档案已满，无法备份，未切换。');
        stash(p);
        if(!persist()){data.profiles.pop();throw Error('无法保存本机备份，未切换。')}
      }
      e.pending=false;e.conflict=false;conflicts.delete(p.id);adopt({...payload,token:e.token});return true;
    }finally{paused=false}
  }
  async function fuse(){
    const id=data.active,e=entry();
    if(!e||e.expired)throw Error('请登录此云端档案后再合成。');

    // Flush the fifth draw before asking the server to spend the shards.
    clearTimeout(timer);
    while(busy)await new Promise(resolve=>setTimeout(resolve,50));
    if(paused||accounts[id]!==e||data.active!==id)throw Error('档案已切换，请重试。');
    if((e.conflict||e.pending||fingerprint(active())!==e.baseline)&&!await sync(id)){
      throw Error(e.conflict&&conflicts.has(id)?conflictText(id):'本次未合成。'+current());
    }
    if(active().shards!==5)throw Error('已核对云端，当前有 '+active().shards+'/5 枚碎片。请查看已解锁皮肤，本次未消耗碎片。');
    if(busy||paused||accounts[id]!==e||data.active!==id)throw Error('正在同步，请稍后再试。');
    busy=true;
    try{
      const payload=await request('/fuse',{method:'POST',token:e.token,body:{revision:e.revision}});
      if(accounts[id]!==e||data.active!==id)throw Error('请登录原档案查看合成结果。');
      paused=true;adopt(payload);return payload.skin;
    }catch(err){
      if(err.status===401){e.expired=true;write();setStatus();throw err}
      // The commit may have succeeded even if the response was lost. Read back, never spend twice.
      try{
        const latest=await request('/me',{token:e.token});
        if(latest.revision>e.revision&&accounts[id]===e&&data.active===id&&!e.pending){
          const unlocked=latest.profile.skins.find(x=>!active().skins.includes(x)&&['abyss','phoenix','chrono','aurora'].includes(x));
          paused=true;adopt(latest);
          if(unlocked&&latest.profile.shards===0)return unlocked;
        }
      }catch{}
      throw Error(err.status?err.message:'尚未确认合成结果，请在玩家档案中同步后查看。');
    }finally{busy=false;paused=false}
  }
  async function gift(code){
    if(busy||!entry())throw Error('请先登录 Amy、Alan 或 Dad 的云端档案');
    const e=entry();
    if(e.pending&&!await sync())throw Error('请先完成云端同步或解决冲突');
    const payload=await request('/gift',{method:'POST',token:e.token,body:{code}});
    paused=true;try{adopt({...payload,token:e.token})}finally{paused=false}
    return payload;
  }
  async function logout(){
    if(!entry())return;
    const p=active(),e=entry();if((e.pending||e.conflict)&&!await sync())throw Error('有未同步成绩，请先完成同步或处理冲突。');
    await request('/logout',{method:'POST',token:e.token});
    delete accounts[p.id];write();
    // Keep this device's downloaded copy, but disallow gift eligibility and writes while logged out.
    let local=data.profiles.find(x=>!x.id.startsWith('cloud:'));if(!local){local=sanitizeProfile({name:'默认玩家',id:crypto.randomUUID()});data.profiles.push(local)}
    data.active=local.id;persist();setStatus();onChanged?.();
  }
  async function leaderboard(){try{const res=await request('/rank');rank=res.players||[];rankReady=true;return rank}catch{rankReady=false;return rank}}
  window.addEventListener('pagehide',()=>{if(entry()?.pending&&!busy&&!paused)sync()});
  window.addEventListener('online',()=>{if(entry())sync()});
  return {auth,fuse,conflictText,change,sync,refresh,gift,logout,useCloud,leaderboard,isOnline:()=>!!entry()&&!entry().expired,isConflict:()=>!!entry()?.conflict,status:current,setStatus,rank:()=>rank,rankReady:()=>rankReady,hasSession:id=>!!accounts[id]&&!accounts[id].expired};
}
