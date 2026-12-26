// Narrow same-origin adapter. Player credentials go only to the existing game database service.
const UPSTREAM = 'https://neon-run-cloud-sync.beigemoss20.chatgpt.site';
const SITE_ORIGINS = new Set(['https://www.solourwork.com','https://solourwork.com']);
const routes = {health:'GET',rank:'GET',me:'GET',auth:'POST',save:'PUT',gift:'POST',logout:'POST'};
const json = (data,status=200) => new Response(JSON.stringify(data), {status, headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const bad=(error,status)=>json({ok:false,error},status);
export async function onRequest({request,params}) {
  const pageOrigin = new URL(request.url).origin;
  const origin = request.headers.get('Origin');
  if(!SITE_ORIGINS.has(pageOrigin)|| (origin && origin!==pageOrigin)) return bad('不支持此访问来源。',403);
  const endpoint = String(params.endpoint||'');
  if(!Object.hasOwn(routes,endpoint)) return bad('未找到云端接口。',404);
  if(request.method!==routes[endpoint]) return bad('请求方式不正确。',405);
  const authorization=request.headers.get('Authorization');
  if(authorization&&!/^Bearer [0-9a-f]{64}$/.test(authorization)) return bad('登录凭证无效。',401);
  const headers = new Headers({'Accept':'application/json','Origin':pageOrigin});
  if(authorization) headers.set('Authorization',authorization);
  let body;
  if(request.method!=='GET'){
    const length=Number(request.headers.get('Content-Length')||0);
    if(length>100000) return bad('档案过大。',413);
    body=await request.text();
    if(body.length>100000) return bad('档案过大。',413);
    if(body) headers.set('Content-Type','application/json');
  }
  // Retries are restricted to transient failures and operations with a safe repeat:
  // GET is read-only; auth registration has a unique player ID and never overwrites.
  // Saves, gifts and logout are never automatically replayed.
  const ref='NR-'+crypto.randomUUID().slice(0,8).toUpperCase();
  const attempts=request.method==='GET'||endpoint==='auth'?2:1;
  const transient=new Set([500,502,503,504,520,521,522,523,524]);
  let failure={kind:'network',status:0};
  for(let attempt=0;attempt<attempts;attempt++){
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),attempts===2?10000:18000);
    try{
      const upstream=await fetch(UPSTREAM+'/'+endpoint,{method:request.method,headers,body,redirect:'manual',cache:'no-store',signal:controller.signal});
      const status=upstream.status, contentType=upstream.headers.get('Content-Type')||'';
      if(/application\/json/i.test(contentType)){
        const data=await upstream.json();
        if(!transient.has(status)||attempt===attempts-1){
          if(transient.has(status)) return json({...data,error:(data.error||'云端服务暂时不可用')+'（'+ref+'）',reference:ref},status);
          return json(data,status);
        }
        failure={kind:'upstream',status};
      }else{
        failure={kind:'non_json',status};
        // Explicit denials, redirects and successful non-JSON pages are not retried.
        if(!transient.has(status))break;
      }
    }catch(e){
      failure={kind:e?.name==='AbortError'?'timeout':'network',status:0};
    }finally{clearTimeout(timeout)}
    if(attempt+1<attempts) await new Promise(resolve=>setTimeout(resolve,250));
  }
  // Never log bodies, credentials, profiles, headers, or player names.
  console.warn(JSON.stringify({event:'neon_cloud_failure',ref,endpoint,kind:failure.kind,status:failure.status}));
  const status=failure.status;
  const detail=status?'云端网关返回 HTTP '+status:failure.kind==='timeout'?'连接云端超时':'云端网络连接中断';
  const hint=endpoint==='auth'?'请稍后再试；如提示已注册，请直接登录。':'请稍后重试。';
  return json({ok:false,error:detail+'，'+hint+'本机档案已保留。（'+ref+'）',reference:ref,upstreamStatus:status},502);

}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const match = path.match(/^\/downloads\/neon-run\/api\/([^/]+)\/?$/);
    if (match) return onRequest({request, params:{endpoint:match[1]}});
    if (path.startsWith('/downloads/neon-run/api/')) return bad('未找到云端接口。',404);
    return env.ASSETS.fetch(request);
  }
};
