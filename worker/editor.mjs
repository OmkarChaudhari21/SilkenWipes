import { approvalRoute } from "./approval.mjs";
import { renderContent } from "./content.mjs";
import { catalogueValues, validateCatalogue, catalogueRender } from "./catalogue.mjs";
// Identity headers are set by Sites dispatch after authenticating the visitor.
export function founderEditor(base, adminAssets, template, policy) {
  const escape=s=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const reply=(data,status=200,extra={})=>new Response(typeof data==="string"?data:JSON.stringify(data),{status,headers:{...policy,"Cache-Control":"no-store","Content-Type":typeof data==="string"?"text/html; charset=utf-8":"application/json",...extra}});
  const denied=()=>reply({error:"This account does not have editing access."},403);
  const authorized=(request,env)=>{
    const id=request.headers.get("oai-authenticated-user-id");
    const email=request.headers.get("oai-authenticated-user-email")?.toLowerCase().trim();
    const allowed=(env.FOUNDER_EDITOR_EMAILS||"").split(",").map(x=>x.trim().toLowerCase());
    return id&&email&&allowed.includes(email)?{id,email}:null;
  };
  async function load(env,revision) {
    const row=revision===0?null:await env.DB.prepare(
      revision?"SELECT revision, content FROM founder_content WHERE revision = ?":
        "SELECT revision, content FROM founder_content ORDER BY revision DESC LIMIT 1"
    ).bind(...(revision?[revision]:[])).first();
    const values=row?{...template.seed,...JSON.parse(row.content)}:{...template.seed,...template.publishedValues};
    values.__products=catalogueValues(template,values);
    return {revision:row?row.revision:0,values};
  }
  function valid(values) {
    if(!values||Array.isArray(values)||typeof values!=="object")return false;
    if(Object.keys(values).length!==template.fields.length+1||!validateCatalogue(values.__products,template))return false;
    return template.fields.every(f=>{
      const v=values[f.key];
      if(typeof v!=="string"||v.length>f.max||!v.trim()||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e]/u.test(v))return false;
      if(f.type==="image")return template.publicAssets.includes(v)&&/^assets\/[\w.-]+$/.test(v)||/^\/media\/[a-f0-9-]{36}\.(png|jpg|webp)$/.test(v);
      return true;
    });
  }
  async function bytes(request,limit){
    const reader=request.body?.getReader();if(!reader)throw Error("body");
    const chunks=[];let length=0;
    for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>limit){await reader.cancel();throw Error("size")}chunks.push(value)}
    const result=new Uint8Array(length);let pos=0;for(const chunk of chunks){result.set(chunk,pos);pos+=chunk.length}return result;
  }
  function renderPublished(template,values){
    const original={...values};delete original.__products;
    const html=renderContent(template,values);
    return JSON.stringify(catalogueValues(template,original))===JSON.stringify(values.__products)?html:catalogueRender(html,values.__products);
  }
  return {
    async fetch(request,env) {
      const url=new URL(request.url),path=url.pathname;
      if(path==="/published-content.json"&&["GET","HEAD"].includes(request.method)){
        try{
          const current=env.DB?await load(env):{revision:0,values:{...template.seed,...template.publishedValues}};
          current.values.__products=catalogueValues(template,current.values);
          const images=[...new Set([...Object.values(current.values).filter(v=>typeof v==="string"&&v.startsWith("/media/")),...current.values.__products.map(p=>p.photo).filter(v=>v.startsWith("/media/"))])].sort();
          return new Response(request.method==="HEAD"?null:JSON.stringify({schema:1,revision:current.revision,values:current.values,images}),{headers:{...policy,"Cache-Control":"no-store","Content-Type":"application/json","X-Robots-Tag":"noindex"}});
        }catch{return reply({error:"Published content temporarily unavailable"},503)}
      }
      if(path.startsWith("/media/")){
        if(!/^\/media\/[a-f0-9-]{36}\.(png|jpg|webp)$/.test(path)||!["GET","HEAD"].includes(request.method))return reply("",404);
        let published=false;
        if(env.DB){
          const current=await load(env);
          published=[...Object.values(current.values),...current.values.__products.map(p=>p.photo)].includes(path);
        }
        if(!published&&!authorized(request,env))return reply("",404);
        const image=await env.BUCKET?.get(path.slice(1));if(!image)return reply("",404);
        const type={png:"image/png",jpg:"image/jpeg",webp:"image/webp"}[path.split(".").at(-1)];
        return new Response(request.method==="HEAD"?null:image.body,{headers:{...policy,"Content-Type":type,"Cache-Control":published?"public, max-age=31536000, immutable":"no-store"}});
      }
      if(path==="/admin"||path==="/admin/"||path.startsWith("/api/admin/")||path.startsWith("/admin-assets/")){
        const user=authorized(request,env);
        if(!user){
          if((path==="/admin"||path==="/admin/")&&request.method==="GET"&&!request.headers.get("oai-authenticated-user-id")){
            return reply('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><link rel="stylesheet" href="/styles.css"><title>Founder sign in</title><main class="wrap"><h1>Founder editor</h1><p>Sign in with your approved ChatGPT account to edit Silken Wipes.</p><a class="button button-solid" target="_top" href="/signin-with-chatgpt?return_to=%2Fadmin">Sign in to edit</a><p><a href="/">View website</a></p></main></html>');
          }
          return denied();
        }
        if(request.method==="GET"&&(path==="/admin"||path==="/admin/"))return reply(adminAssets.html);
        if(request.method==="GET"&&path==="/admin-assets/editor.js")return new Response(adminAssets.js,{headers:{...policy,"Cache-Control":"no-store","Content-Type":"text/javascript; charset=utf-8"}});
        if(request.method==="GET"&&path==="/admin-assets/editor.css")return new Response(adminAssets.css,{headers:{...policy,"Cache-Control":"no-store","Content-Type":"text/css; charset=utf-8"}});
        if(!env.DB)return reply({error:"Editor storage is unavailable. No changes have been saved."},503);
        try{
          const approval=await approvalRoute(request,env,user,{load,reply,render:renderPublished,template,valid});
          if(approval)return approval;
          if(path==="/api/admin/sync"&&request.method==="GET"){
            const current=await load(env);
            try{
              const response=await fetch("https://raw.githubusercontent.com/OmkarChaudhari21/SilkenWipes/main/content/published.json?t="+Math.floor(Date.now()/60000),{redirect:"error",signal:AbortSignal.timeout(8000),headers:{"Cache-Control":"no-cache"}});
              if(!response.ok)return reply({state:"pending",revision:current.revision,url:"https://github.com/OmkarChaudhari21/SilkenWipes/actions"});
              const saved=await response.json();
              return reply({state:saved.schema===1&&saved.revision===current.revision?"synced":"pending",revision:current.revision,url:"https://github.com/OmkarChaudhari21/SilkenWipes/actions"});
            }catch{return reply({state:"unknown",revision:current.revision,url:"https://github.com/OmkarChaudhari21/SilkenWipes/actions"})}
          }
          if(path==="/api/admin/content"&&request.method==="GET"){
            const version=url.searchParams.get("revision");
            if(version!==null&&!/^\d{1,9}$/.test(version))return reply({error:"Invalid version"},400);
            const current=await load(env);
            const selected=version===null?current:await load(env,Number(version));
            const canApprove=!!env.FOUNDER_REVIEWER_EMAIL&&user.email===env.FOUNDER_REVIEWER_EMAIL.trim().toLowerCase();
            const history=(await env.DB.prepare("SELECT revision, saved_at, editor_email FROM founder_content ORDER BY revision DESC LIMIT 20").all()).results;
            return reply({...selected,currentRevision:current.revision,fields:template.fields.filter(f=>!template.catalogue.productFields.includes(f.key)),history,email:user.email,canApprove});
          }
          if(request.method==="POST"&&request.headers.get("Origin")!==url.origin)return denied();
          if(request.method==="POST"&&request.headers.get("Sec-Fetch-Site")==="cross-site")return denied();
          if(path==="/api/admin/content"&&request.method==="POST"){
            if(request.headers.get("Content-Type")?.split(";")[0]!=="application/json")return reply({error:"JSON required"},415);
            const data=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(await bytes(request,250000)));
            if(!Number.isSafeInteger(data.revision)||data.revision<0||!valid(data.values))return reply({error:"Check the fields and try again."},400);
            const imagePaths=[...template.fields.filter(f=>f.type==="image").map(f=>data.values[f.key]),...data.values.__products.map(p=>p.photo)];
            for(const path of imagePaths){
              if(path.startsWith("/media/")&&!await env.BUCKET?.head(path.slice(1)))return reply({error:"An uploaded image is unavailable."},400);
              if(path.startsWith("assets/")&&!template.publicAssets.includes(path))return reply({error:"An image is unavailable."},400);
            }
            const result=await env.DB.prepare("INSERT INTO founder_drafts (content, editor_id, editor_email, saved_at, base_revision) SELECT ?, ?, ?, ?, ? WHERE COALESCE((SELECT MAX(revision) FROM founder_content), 0) = ?")
              .bind(JSON.stringify(data.values),user.id,user.email,new Date().toISOString(),data.revision,data.revision).run();
            if(!result.meta.changes)return reply({error:"The live website has changed. Reload the latest version before submitting a draft."},409);
            return reply({saved:true,draftId:Number(result.meta.last_row_id),revision:data.revision,published:false});
          }
          if(path==="/api/admin/image"&&request.method==="POST"){
            if(!env.BUCKET)return reply({error:"Image storage is unavailable"},503);
            const file=await bytes(request,5*1024*1024);
            let ext;
            if(file[0]===137&&new TextDecoder().decode(file.slice(1,4))==="PNG"&&file[4]===13&&file[5]===10&&file[6]===26&&file[7]===10)ext="png";
            if(file[0]===255&&file[1]===216&&file[2]===255)ext="jpg";
            if(new TextDecoder().decode(file.slice(0,4))==="RIFF"&&new TextDecoder().decode(file.slice(8,12))==="WEBP")ext="webp";
            if(!ext)return reply({error:"Choose a PNG, JPG or WebP image under 5 MB."},400);
            const key="media/"+crypto.randomUUID()+"."+ext;
            await env.BUCKET.put(key,file,{httpMetadata:{contentType:{png:"image/png",jpg:"image/jpeg",webp:"image/webp"}[ext]}});
            return reply({url:"/"+key});
          }
          return reply({error:"Not found"},404);
        }catch{return reply({error:"The editor could not complete this request. No confirmation of a saved change was received."},503)}
      }
      if(["/","/index.html"].includes(path)&&["GET","HEAD"].includes(request.method)&&env.DB){
        try{
          const {values,revision}=await load(env);
          if(revision||template.publishedValues){
            const html=renderPublished(template,values);
            return new Response(request.method==="HEAD"?null:html,{headers:{...policy,"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}});
          }
        }catch{return reply("The website is temporarily unavailable. Please try again shortly.",503)}
      }
      return base.fetch(request,env);
    }
  };
}
