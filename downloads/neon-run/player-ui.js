import {SKINS,SKIN_TIERS,BOX_SKINS,BOX_COST,SHARDS_NEEDED,drawShard,fuseSkin,skinFor,buySkin,makeProfile,ranking,mergeProfiles} from './profiles.js?v=57';
import {DIFFICULTIES,CHALLENGES} from './engine.js?v=57';
const $=id=>document.getElementById(id);
const fmt=n=>Math.round(n||0).toLocaleString('zh-CN');
const time=t=>{const s=Math.floor(t);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const el=(tag,cls,content)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(content!==undefined)e.textContent=content;return e};
const avatar=(id,cls='')=>{const img=el('img',cls);img.src='./'+skinFor(id).img;img.alt='';return img};
export function createPlayerUI({data,save,onChanged,onClose,settings,cloud}){
  let panel='profile',open=false,filter='全部',revealing=false,fusing=false;
  const active=()=>data.profiles.find(p=>p.id===data.active)||data.profiles[0];
  function msg(message,error=false){$('centerMessage').textContent=message;$('centerMessage').classList.toggle('error',error)}
  function persist(message=''){
    const ok=save();onChanged();render();
    msg(ok?message:'无法写入浏览器存储，请立即导出档案备份。',!ok);
  }
  function select(id){if(data.active===id)return;if(id.startsWith('cloud:')&&!cloud.hasSession(id)){msg('请重新登录此云端档案。',true);return}data.active=id;cloud.setStatus();persist('已切换到 '+active().name);cloud.refresh()}
  function selectPage(p){if(p==='box'&&panel!==p)cloud.refresh().then(()=>{if(open&&!fusing&&panel==='box')renderBox(active())});panel=p;document.querySelectorAll('[data-panel]').forEach(b=>{const on=b.dataset.panel===p;b.classList.toggle('active',on);b.setAttribute('aria-current',on?'page':'false')});document.querySelectorAll('[data-page]').forEach(e=>e.classList.toggle('hidden',e.dataset.page!==p));$('centerTitle').textContent={profile:'玩家档案',shop:'皮肤商店',box:'星核盲盒',rank:'云端排行榜'}[p];msg('');render();if(p==='rank'){cloud.leaderboard().then(()=>{if(open&&panel==='rank')render()})}}
  function renderProfile(p){
    const list=$('profileList');list.replaceChildren();
    for(const other of data.profiles.filter(x=>!x.id.startsWith('cloud:')||cloud.hasSession(x.id)||x.id===p.id)){
      const selected=other.id===p.id,b=el('button','profile-entry'+(selected?' active':''));b.type='button';b.setAttribute('aria-pressed',selected?'true':'false');
      const label=el('span');label.append(el('strong','',other.name),el('small','',fmt(other.wallet)+' 可用积分'));
      b.append(avatar(other.skin),label);if(selected)b.append(el('i','','✓'));b.addEventListener('click',()=>select(other.id));list.append(b);
    }
    $('profileHero').src='./'+skinFor(p.skin).img;$('profileName').textContent=p.name;$('profileSkin').textContent=skinFor(p.skin).name;
    $('profileEarned').textContent=fmt(p.earned);$('profileRuns').textContent=fmt(p.runs);$('profileWins').textContent=fmt(p.wins);$('profileSkins').textContent=p.skins.length+'/'+SKINS.length;renderCloud(p);
    const history=$('historyList');history.replaceChildren();$('historyEmpty').classList.toggle('hidden',p.history.length>0);
    for(const h of p.history){
      const date=new Date(h.date),tr=el('tr'),challenge=el('td','',DIFFICULTIES[h.difficulty].name+' · '+(h.challenge==='time'?'限时':'积分')+' · 第'+h.stage+'关');
      challenge.append(el('small','record-time',Number.isFinite(date.getTime())?date.toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):''));
      tr.append(challenge,el('td',h.won?'record-win':'record-loss',h.won?'通过':'失败'),el('td','',h.seconds<60?h.seconds.toFixed(1)+'s':time(h.seconds)),el('td','',fmt(h.score)),el('td','record-points','+'+fmt(h.earned)));history.append(tr);
    }
  }
  function skinCard(p,skin){
    const equipped=p.skin===skin.id,owned=p.skins.includes(skin.id),afford=!skin.box&&!skin.gift&&p.wallet>=skin.price;
    const card=el('article','skin-card tier-'+SKIN_TIERS.indexOf(skin.tier)+(equipped?' equipped':''));card.style.setProperty('--skin-color',skin.color);
    const art=el('div','skin-art'),img=avatar(skin.id);img.loading='lazy';
    art.append(img,el('span','skin-status',equipped?'已装备':owned?'已拥有':'待解锁'),el('span','skin-tier',skin.tier));
    const body=el('div','skin-content');body.append(el('h3','',skin.name),el('p','',skin.desc),el('div','skin-price',owned?(skin.price===0&&!skin.box&&!skin.gift?'免费':'永久拥有'):skin.gift?'作者赠礼专属':skin.box?'星核盲盒专属':fmt(skin.price)+' 积分'));
    const label=equipped?'当前装备':owned?'装备皮肤':skin.gift?'专属码领取':skin.box?'碎片合成解锁':afford?'兑换并装备':'还差 '+fmt(skin.price-p.wallet)+' 分';
    const b=el('button',equipped||!owned&&!afford?'cannot-buy':owned?'mini-secondary':'mini-primary',label);
    b.type='button';b.disabled=equipped||(!owned&&!afford);b.setAttribute('aria-label',skin.name+' · '+label);
    b.addEventListener('click',()=>{const result=buySkin(p,skin.id);if(result.ok)persist(skin.name+' · '+result.reason);else msg(result.reason,true)});
    body.append(b);card.append(art,body);return card;
  }
  function renderShop(p){
    const filters=$('shopFilters');filters.replaceChildren();
    for(const name of ['全部',...SKIN_TIERS.slice(0,-1),'已拥有']){
      const b=el('button','shop-filter'+(filter===name?' active':''),name);b.type='button';b.setAttribute('aria-pressed',String(filter===name));
      b.onclick=()=>{filter=name;renderShop(p)};filters.append(b);
    }
    const skins=SKINS.filter(s=>filter==='已拥有'?p.skins.includes(s.id):!s.box&&!s.gift&&(filter==='全部'||s.tier===filter));
    $('shopCount').textContent=skins.length+' 款';
    const grid=$('skinGrid');grid.replaceChildren(...skins.map(s=>skinCard(p,s)));
  }
  function renderBox(p){
    const owned=BOX_SKINS.filter(s=>p.skins.includes(s.id)).length,shards=p.shards||0;
    $('shardCount').textContent=shards+' / '+SHARDS_NEEDED;
    [...$('shardMeter').children].forEach((x,i)=>x.classList.toggle('filled',i<shards));
    $('boxOwned').textContent=owned+' / '+BOX_SKINS.length;
    $('drawShardBtn').disabled=cloud.isConflict()||owned===BOX_SKINS.length||shards>=SHARDS_NEEDED||p.wallet<BOX_COST;
    $('fuseSkinBtn').disabled=owned===BOX_SKINS.length||shards<SHARDS_NEEDED;
    $('boxNotice').textContent=owned===BOX_SKINS.length?'已集齐所有神话皮肤！':shards===SHARDS_NEEDED?'星核已集齐，可以合成！':p.wallet<BOX_COST?'还差 '+fmt(BOX_COST-p.wallet)+' 积分即可抽取':'每次抽取必得一枚星核碎片';
    if(cloud.isConflict()){
      $('boxNotice').textContent=cloud.conflictText();
      if(shards>=SHARDS_NEEDED)$('boxNotice').textContent+=' 合成前会重新核对。';
    }
    $('boxGrid').replaceChildren(...BOX_SKINS.map(s=>skinCard(p,s)));
    const gifts=SKINS.filter(s=>s.gift);$('giftGrid').replaceChildren(...gifts.map(s=>skinCard(p,s)));
    const mine=gifts.find(s=>p.id==='cloud:'+s.gift);
    $('giftClaim').disabled=!cloud.isOnline()||!mine||p.skins.includes(mine.id);
    $('giftStatus').textContent=mine&&p.skins.includes(mine.id)?'你的作者赠礼已永久领取。':mine&&cloud.isOnline()?'专属赠礼待领取，无需积分。':'请先登录 Amy、Alan 或 Dad 的对应云端档案。';
  }
  $('drawShardBtn').addEventListener('click',()=>{
    if(cloud.isConflict()){renderBox(active());return}
    const r=drawShard(active());if(r.ok){persist(r.reason);$('boxNotice').textContent=r.reason;$('shardMeter').classList.remove('pulse');requestAnimationFrame(()=>$('shardMeter').classList.add('pulse'))}else msg(r.reason,true);
  });
  function showReveal(skin){
    revealing=true;const reveal=$('skinReveal');
    reveal.style.setProperty('--reveal-color',skin.color);$('revealHero').src='./'+skin.img;$('revealHero').alt=skin.name;
    $('revealName').textContent=skin.name;$('revealDesc').textContent=skin.desc+(cloud.isOnline()?' · 已保存至云端':' · 已保存到本机');
    const stars=$('revealStars');stars.replaceChildren();
    for(let i=0;i<20;i++){
      const star=el('i');star.style.setProperty('--angle',(i*137.508%360)+'deg');
      star.style.setProperty('--radius',(28+(i*17%34))+'vmin');star.style.setProperty('--delay',((i%6)*.038)+'s');star.style.setProperty('--spark-size',(4+i%4*2)+'px');stars.append(star);
    }
    $('center').inert=true;reveal.classList.remove('hidden');
    $('revealConfirm').focus({preventScroll:true});
  }
  function dismissReveal(){
    if(!revealing)return;revealing=false;$('skinReveal').classList.add('hidden');$('center').inert=false;
    const button=$('fuseSkinBtn');(button.disabled?$('centerClose'):button).focus({preventScroll:true});
  }
  $('revealConfirm').addEventListener('click',dismissReveal);
  $('fuseSkinBtn').addEventListener('click',async()=>{
    if(fusing||revealing||cloudBusy)return;
    if(active().id.startsWith('cloud:')){
      fusing=true;$('center').inert=true;$('fuseSkinBtn').disabled=true;
      $('boxNotice').textContent='正在确认碎片并保存合成结果…';
      try{
        const id=await cloud.fuse();render();showReveal(skinFor(id));
      }catch(err){render();$('boxNotice').textContent=err.message;msg(err.message,true)}
      finally{fusing=false;if(!revealing)$('center').inert=false}
      return;
    }
    const oldSkin=active().skin,r=fuseSkin(active());if(r.ok){if(!save()){const p=active();p.skins=p.skins.filter(k=>k!==r.skin.id);p.skin=oldSkin;p.shards+=SHARDS_NEEDED;render();msg('本机存储空间不足，未扣碎片。',true);return}onChanged();render();$('boxNotice').textContent=r.reason;$('boxGrid').querySelector('.equipped')?.classList.add('unlocked-now');showReveal(r.skin)}else msg(r.reason,true);
  });
  function renderRank(p){
    const d=$('rankDifficulty').value,mode=$('rankMode').value;
    $('rankBestLabel').textContent=mode==='time'?'最佳生存':'最佳积分';
    const rank=ranking(cloud.rankReady()?cloud.rank():data.profiles,d,mode),list=$('leaderboardList');list.replaceChildren();$('rankEmpty').classList.toggle('hidden',rank.length>0);
    $('rankStatus').textContent=cloud.rankReady()?'云端实时排行 · 昵称、皮肤及成绩公开；钱包及历史详情不公开。':'云端暂未连接 · 当前显示本机排行，不代表全站成绩。';
    let currentRank=0,last=null;
    rank.forEach((r,i)=>{
      if(!last||last.cleared!==r.cleared||last.best!==r.best)currentRank=i+1;last=r;
      const tr=el('tr',r.id===p.id?'me':''),name=el('td'),cell=el('div','rank-player');cell.append(avatar(r.skin),el('span','',r.name+(r.id===p.id?'（你）':'')));name.append(cell);
      tr.append(el('td','',String(currentRank).padStart(2,'0')),name,el('td','',r.cleared+' 关'),el('td','record-points',mode==='time'?time(r.best):fmt(r.best)+' 分'));list.append(tr);
    });
  }
  function render(){
    const p=active();$('centerWallet').textContent=fmt(p.wallet);
    if(panel==='profile')renderProfile(p);else if(panel==='shop')renderShop(p);else if(panel==='box')renderBox(p);else renderRank(p);
  }
  function show(p){open=true;cloud.setStatus();if(p==='profile'||p==='box'||p==='shop')cloud.refresh().then(()=>{if(open&&!fusing&&(panel==='shop'||panel==='box'))render()});$('rankDifficulty').value=settings().difficulty;$('rankMode').value=settings().challenge;selectPage(p);$('centerClose').focus({preventScroll:true})}
  function close(){if(fusing)return;if(revealing){dismissReveal();return}if(!open)return;open=false;onClose()}
  function nameFromInput(){const name=$('playerName').value.trim().replace(/[\u0000-\u001f\u007f]/g,'').slice(0,24);if(!name){msg('请输入玩家名。',true);$('playerName').focus();return null}return name}
  $('profileForm').addEventListener('submit',e=>{e.preventDefault();const name=nameFromInput();if(!name)return;if(data.profiles.length>=100){msg('本机最多保存 100 个档案。',true);return}if(data.profiles.some(p=>p.name.toLowerCase()===name.toLowerCase())){msg('这个玩家名已存在，请直接选择对应档案。',true);return}const p=makeProfile(name);data.profiles.push(p);data.active=p.id;$('playerName').value='';persist('已创建 '+name+' 的独立档案。')});
  $('renamePlayer').addEventListener('click',()=>{const name=nameFromInput();if(!name)return;const p=active();if(p.id.startsWith('cloud:')){msg('云端玩家身份不可改名。',true);return}if(data.profiles.some(x=>x.id!==p.id&&x.name.toLowerCase()===name.toLowerCase())){msg('这个玩家名已经存在。',true);return}p.name=name;p.updated=Date.now();$('playerName').value='';persist('玩家名已更新。')});
  $('exportProfiles').addEventListener('click',()=>{const blob=new Blob([JSON.stringify({format:'neon-run-v4',exportedAt:Date.now(),profiles:data.profiles},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='neon-run-玩家档案-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);msg('档案备份已生成。')});
  $('importProfiles').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{if(file.size>3000000)throw Error('备份文件过大。');const raw=JSON.parse(await file.text());if(Array.isArray(raw.profiles))raw.profiles=raw.profiles.map(p=>p?.id?.startsWith('cloud:')?{...p,id:crypto.randomUUID(),name:p.name+'（本地备份）'}:p);const r=mergeProfiles(data,raw);persist('导入完成：新增 '+r.added+' 个档案，更新 '+r.updated+' 个档案。')}catch(err){msg(err.message||'导入失败。',true)}finally{e.target.value=''}});
  function renderCloud(p=active()){
    const online=cloud.isOnline();$('cloudStatus').textContent=cloud.status();$('profileStorage').textContent=online?'云端档案（本机缓存）':'本机档案';
    $('cloudForm').classList.toggle('hidden',online);$('cloudConnected').classList.toggle('hidden',!online);$('cloudResolve').classList.toggle('hidden',!cloud.isConflict());
    $('renamePlayer').disabled=p.id.startsWith('cloud:');
    if(!online&&!$('cloudName').value&&p.name!=='默认玩家')$('cloudName').value=p.name;updateEnrollment();
  }
  let cloudBusy=false;
  async function cloudAction(fn){if(cloudBusy)return;cloudBusy=true;try{await fn()}catch(err){msg(err.message||'云端服务连接失败。',true)}finally{cloudBusy=false;renderCloud()}}
  async function login(register){
    const name=$('cloudName').value.trim(),password=$('cloudPassword').value,enrollmentCode=$('cloudEnrollment').value;
    if(name.length<2||password.length<8){msg('请输入至少 2 字的玩家名和至少 8 位的密码。',true);return}
    if(register&&['amy','alan','dad'].includes(name.toLowerCase())&&!enrollmentCode){msg('首次注册专属玩家需填写领取码。',true);$('cloudEnrollment').focus();return}
    await cloudAction(async()=>{msg(register?'正在注册并上传档案…':'正在登录…');
      const p=await cloud.auth(name,password,register,enrollmentCode);$('cloudPassword').value='';$('cloudEnrollment').value='';$('cloudName').value='';render();msg(cloud.isConflict()?cloud.conflictText():p.name+' · 云端档案已连接',cloud.isConflict());
    });
  }
  function updateEnrollment(){const special=['amy','alan','dad'].includes($('cloudName').value.normalize('NFKC').trim().toLowerCase());$('cloudEnrollment').classList.toggle('hidden',!special);$('cloudEnrollmentLabel').classList.toggle('hidden',!special)}
  $('cloudName').addEventListener('input',updateEnrollment);
  $('cloudForm').addEventListener('submit',e=>{e.preventDefault();login(false)});
  $('cloudRegister').addEventListener('click',()=>login(true));
  $('cloudSync').addEventListener('click',()=>cloudAction(async()=>{await cloud.refresh();render();msg(cloud.status(),cloud.isConflict())}));
  $('cloudResolve').addEventListener('click',()=>cloudAction(async()=>{if(await cloud.useCloud()){render();msg('已切换到云端档案，本机进度已另存为备份。')}}));
  $('cloudLogout').addEventListener('click',()=>cloudAction(async()=>{await cloud.logout();render();msg('已退出云端。')}));
  $('giftForm').addEventListener('submit',e=>{e.preventDefault();cloudAction(async()=>{const code=$('giftCode').value;const result=await cloud.gift(code);$('giftCode').value='';render();if(result.already)msg('你已经领取了此赠礼。');else{msg('作者赠礼已永久解锁！');showReveal(skinFor(result.gift))}})});
  function cloudStatus(){if(open){$('cloudStatus').textContent=cloud.status();$('cloudResolve').classList.toggle('hidden',!cloud.isConflict());if(panel==='profile')renderCloud();if(panel==='box'&&!fusing&&(cloud.isConflict()||cloud.status()==='云端已同步'))renderBox(active())}}
  $('rankDifficulty').addEventListener('change',render);$('rankMode').addEventListener('change',render);
  document.querySelectorAll('[data-panel]').forEach(b=>b.addEventListener('click',()=>selectPage(b.dataset.panel)));
  $('centerClose').addEventListener('click',close);
  return {show,close,render,cloudStatus,isOpen:()=>open};
}
