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
  let upstream;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),18000);
  try{
    upstream=await fetch(UPSTREAM+'/'+endpoint,{method:request.method,headers,body,redirect:'manual',cache:'no-store',signal:controller.signal});
    if(!/application\/json/i.test(upstream.headers.get('Content-Type')||'')) return bad('云存档服务暂时无法响应，请稍后再试，本机档案不会丢失。',502);
    const data=await upstream.json();
    return json(data,upstream.status);
  }catch{
    return bad('无法连接云存档服务，请稍后重试。本机档案已保留。',503);
  }finally{clearTimeout(timeout)}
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
