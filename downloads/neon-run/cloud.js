import {sanitizeProfile} from './profiles.js?v=52';
export const CLOUD_ORIGIN=(globalThis.location?.origin || 'https://www.solourwork.com')+'/downloads/neon-run/api';
const KEY='neon-run-cloud-v1';
const fingerprint=p=>JSON.stringify(p);
export function createCloud({data,storage,persist,onStatus,onChanged,canApply=()=>true}){
  let accounts={};try{accounts=JSON.parse(storage.getItem(KEY))||{}}catch{}
  let busy=false,paused=false,timer=null,rank=[],rankReady=false;
  let status='未登录 · 本机档案';
  const active=()=>data.profiles.find(p=>p.id===data.active)||data.profiles[0];
  const entry=()=>accounts[active().id];
  const write=()=>{try{storage.setItem(KEY,JSON.stringify(accounts));return true}catch{return false}};
  const report=(text)=>{status=text;onStatus?.(text)};
  const current=()=>entry()?status:'未登录 · 本机档案';
  function setStatus(){if(!entry())report('未登录 · 本机档案');else if(entry().expired)report('登录已过期 · 请重新登录');else if(entry().conflict)report('云端冲突 · 已保留本机档案');else if(entry().pending)report('待同步 · 数据已保存本机');else report('云端已连接')}
  async function request(path,{method='GET',body,token}={}){
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);
    try{
      const res=await fetch(CLOUD_ORIGIN+path,{method,mode:'same-origin',credentials:'omit',cache:'no-store',headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:controller.signal});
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
    write();persist();report('云端已同步');onChanged?.();return p;
  }
  async function auth(name,password,register=false,enrollmentCode=''){
    if(busy)throw Error('正在同步，请稍后');
    paused=true;
    try{
      const local=register?data.profiles.find(p=>!p.id.startsWith('cloud:')&&p.name.toLowerCase()===name.trim().normalize('NFKC').toLowerCase()):null;
      const payload=await request('/auth',{method:'POST',body:{name,password,register,enrollmentCode,...(local?{profile:local}:{})}});
      return adopt(payload,local);
    }finally{paused=false}
  }
  function change(){
    const p=active(),e=entry();if(paused||!e||e.expired)return;
    if(fingerprint(p)!==e.baseline){e.pending=true;write();if(!e.conflict)report('待同步 · 正在上传');clearTimeout(timer);timer=setTimeout(()=>sync(p.id),350)}else setStatus();
  }
  async function sync(id=data.active){
    if(busy||paused)return false;
    const e=accounts[id],p=locate(id);if(!e||!p||e.expired)return false;
    if(e.conflict){report('云端成绩已在另一设备更新，本机进度已保留；请打开档案处理');return false}
    if(!e.pending&&fingerprint(p)===e.baseline){report('云端已同步');return true}
    const snap=JSON.parse(JSON.stringify(p));busy=true;report('同步中…');
    try{
      const payload=await request('/save',{method:'PUT',token:e.token,body:{revision:e.revision,profile:snap}});
      if(accounts[id]!==e)return false;
      e.revision=payload.revision;e.baseline=fingerprint(snap);
      e.pending=fingerprint(locate(id))!==e.baseline;write();
      if(data.active===id)report(e.pending?'还有更新待同步':'云端已同步');
      return !e.pending;
    }catch(err){
      e.pending=true;if(err.status===409){e.conflict=true;report('云端冲突 · 本机进度已保留，需手动处理')}else if(err.status===401){e.expired=true;report('云端登录已过期 · 本机进度已保留')}else report('云端暂不可用 · 本机进度已保留');
      write();return false;
    }finally{busy=false;const next=Object.keys(accounts).find(k=>accounts[k].pending&&!accounts[k].conflict&&!accounts[k].expired&&(k!==id||fingerprint(locate(id))!==fingerprint(snap)));if(next)timer=setTimeout(()=>sync(next),500)}
  }
  async function refresh(){
    const id=data.active,e=entry();if(!e||busy||paused)return false;
    if(e.pending)return sync();
    try{
      const payload=await request('/me',{token:e.token});
      if(data.active!==id||!canApply()||busy||e.pending)return false;
      if(payload.revision!==e.revision){paused=true;try{adopt({...payload,token:e.token})}finally{paused=false}}
      else report('云端已同步');return true;
    }catch(err){if(err.status===401){e.expired=true;write()}report(err.status===401?'登录已过期，请重新登录':'云端暂不可用 · 本机档案保留');return false}
  }
  async function useCloud(){
    if(busy||!entry())throw Error('请先登录云端');
    const p=active(),e=entry();paused=true;
    try{const payload=await request('/me',{token:e.token});if(e.pending||e.conflict)stash(p);e.pending=false;e.conflict=false;adopt({...payload,token:e.token});return true}finally{paused=false}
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
    const p=active(),e=entry();if(e.pending&&!await sync())throw Error('有未同步成绩，请先完成同步或处理冲突。');
    await request('/logout',{method:'POST',token:e.token});
    delete accounts[p.id];write();
    // Keep this device's downloaded copy, but disallow gift eligibility and writes while logged out.
    let local=data.profiles.find(x=>!x.id.startsWith('cloud:'));if(!local){local=sanitizeProfile({name:'默认玩家',id:crypto.randomUUID()});data.profiles.push(local)}
    data.active=local.id;persist();setStatus();onChanged?.();
  }
  async function leaderboard(){try{const res=await request('/rank');rank=res.players||[];rankReady=true;return rank}catch{rankReady=false;return rank}}
  window.addEventListener('online',()=>{if(entry())sync()});
  return {auth,change,sync,refresh,gift,logout,useCloud,leaderboard,isOnline:()=>!!entry()&&!entry().expired,isConflict:()=>!!entry()?.conflict,status:current,setStatus,rank:()=>rank,rankReady:()=>rankReady,hasSession:id=>!!accounts[id]&&!accounts[id].expired};
}
