export function contentChanges(template,before,after) {
  const changes=[];
  const display=v=>typeof v==="string"?v:JSON.stringify(v);
  const add=(label,a,b)=>{if(display(a)!==display(b))changes.push({label,before:display(a),after:display(b)})};
  for(const f of template.fields.filter(f=>!template.catalogue.productFields.includes(f.key)))add(f.group+" · "+f.label,before[f.key],after[f.key]);
  const prior=new Map(before.__products.map(p=>[p.id,p])),next=new Map(after.__products.map(p=>[p.id,p]));
  for(const [id,p] of prior)if(!next.has(id))add("Remove product",p.name+" · "+p.spec,"Removed");
  for(const [id,p] of next){
    if(!prior.has(id)){add("Add product","New product",p.name+" · "+p.spec+" · "+p.pack);continue}
    const old=prior.get(id);
    for(const key of ["name","spec","pack","alt","category","unit","photo"])add(p.name+" · "+key,old[key],p[key]);
    add(p.name+" · Pack options",old.variants.map(v=>v.label).join(", "),p.variants.map(v=>v.label).join(", "));
  }
  if(before.__products.map(p=>p.id).join(",")!==after.__products.map(p=>p.id).join(","))add("Product order",before.__products.map(p=>p.name).join(", "),after.__products.map(p=>p.name).join(", "));
  return changes;
}
export async function approvalRoute(request,env,user,services){
  const {load,reply,render,template,valid}=services;
  const url=new URL(request.url),path=url.pathname;
  const canApprove=!!env.FOUNDER_REVIEWER_EMAIL&&user.email===env.FOUNDER_REVIEWER_EMAIL.trim().toLowerCase();
  const metadata="id, editor_email, saved_at, base_revision, state, reviewer_email, reviewed_at, review_note, published_revision";
  if(path==="/api/admin/drafts"&&request.method==="GET"){
    const rows=await env.DB.prepare("SELECT "+metadata+" FROM founder_drafts ORDER BY id DESC LIMIT 50").all();
    return reply({drafts:rows.results,canApprove});
  }
  const match=/^\/api\/admin\/drafts\/([1-9]\d{0,9})(?:\/(approve|reject))?$/.exec(path);
  const preview=path==="/api/admin/preview";
  if(!match&&!preview)return null;
  const id=preview?Number(url.searchParams.get("draft")):Number(match[1]);
  if(!Number.isSafeInteger(id)||id<1)return reply({error:"Choose a valid draft"},400);
  const draft=await env.DB.prepare("SELECT * FROM founder_drafts WHERE id = ?").bind(id).first();
  if(!draft)return reply({error:"Draft not found"},404);
  if(request.method==="GET"&&!match?.[2]){
    const current=await load(env);
    const values={...template.seed,...JSON.parse(draft.content)};
    if(preview){
      const html=render(template,values)
        .replace(/\b(src|href|poster)="((?:assets\/|app\.js|styles\.css)[^"]*)"/g,(_,attr,value)=>attr+'="/'+value+'"')
        .replace("<body>",'<body><aside class="draft-preview-banner">Private draft preview. This version is not published.</aside>');
      return reply(html,200,{"X-Robots-Tag":"noindex, nofollow"});
    }
    return reply({revision:draft.base_revision,currentRevision:current.revision,values,fields:template.fields.filter(f=>!template.catalogue.productFields.includes(f.key)),history:[],draft:{...draft,content:undefined},canApprove,email:user.email,changes:contentChanges(template,current.values,values)});
  }
  if(request.method!=="POST"||!match?.[2])return reply({error:"Method not allowed"},405);
  if(!canApprove)return reply({error:"Only the main admin can approve or reject changes."},403);
  if(request.headers.get("Origin")!==url.origin||request.headers.get("Sec-Fetch-Site")==="cross-site")return reply({error:"Request denied"},403);
  if(match[2]==="reject"){
    if(draft.state!=="pending")return reply({error:"This draft has already been reviewed."},409);
    const rejected=await env.DB.prepare("UPDATE founder_drafts SET state = 'rejected', reviewer_email = ?, reviewed_at = ?, review_note = ? WHERE id = ? AND state = 'pending'")
      .bind(user.email,new Date().toISOString(),"Please revise and submit a new draft.",id).run();
    if(!rejected.meta.changes)return reply({error:"This draft has already been reviewed."},409);
    return reply({rejected:true,id});
  }
  if(draft.state==="approved")return reply({approved:true,id,revision:draft.published_revision});
  if(draft.state!=="pending")return reply({error:"This draft cannot be published."},409);
  if(!valid(JSON.parse(draft.content)))return reply({error:"The draft needs updating before it can be approved."},409);
  const now=new Date().toISOString();
  const result=await env.DB.batch([
    env.DB.prepare("INSERT INTO founder_content (content, editor_id, editor_email, saved_at, draft_id) SELECT content, ?, ?, ?, id FROM founder_drafts WHERE id = ? AND state = 'pending' AND base_revision = COALESCE((SELECT MAX(revision) FROM founder_content), 0) ON CONFLICT(draft_id) DO NOTHING")
      .bind(user.id,user.email,now,id),
    env.DB.prepare("UPDATE founder_drafts SET state = 'approved', reviewer_email = ?, reviewed_at = ?, published_revision = (SELECT revision FROM founder_content WHERE draft_id = ?) WHERE id = ? AND EXISTS (SELECT 1 FROM founder_content WHERE draft_id = ?)")
      .bind(user.email,now,id,id,id),
  ]);
  if(!result[0].meta.changes)return reply({error:"The live website changed after this draft was created. Compare it with the latest version, then save and review an updated draft."},409);
  const published=await env.DB.prepare("SELECT revision FROM founder_content WHERE draft_id = ?").bind(id).first();
  return reply({approved:true,id,revision:published.revision});
}
