import { readFile, writeFile } from "node:fs/promises";
export function editorTemplate(html) {
  const fields = [];
  const seed = {};
  const spans = [];
  let group = "Website";
  const groups = [
    ["hero-heading","Introduction"],["coffee-heading","Café demo"],["factory-heading","Factory tour"],
    ["products-heading","Catalogue"],["order-heading","Contact section"],
  ];
  const ranges = [...html.matchAll(/<section\b[\s\S]*?<\/section>/g)];
  function sectionAt(pos) {
    for(const match of ranges) if(pos>=match.index&&pos<match.index+match[0].length) {
      const title=groups.find(([id])=>match[0].includes('aria-labelledby="'+id+'"'));
      if(title)return title[1];
    }
    return "Website";
  }
  const decode = s => s.replace(/&(amp|lt|gt|quot|middot|times|nbsp|#39);/g,(_,key)=>({amp:"&",lt:"<",gt:">",quot:String.fromCharCode(34),middot:"·",times:"×",nbsp:" ", "#39":String.fromCharCode(39)}[key]));
  function add(start,end,text,label,type="text",section) {
    const key="f"+fields.length;
    fields.push({key,label,type,group:section||sectionAt(start),max:type==="image"?180:900});
    seed[key]=decode(text);
    spans.push({start,end,key,original:text});
  }
  for (const match of html.matchAll(/<(h[123]|p|em)\b([^>]*)>([^<>]+)<\/\1>/g)) {
    if(/(?:sr-only|field-help|role="status"|id="(?:receipt|message|quote|finder|factory-position))/.test(match[2]))continue;
    if(match.index>html.indexOf('<dialog'))continue;
    const text=match[3];
    if(!text.trim())continue;
    const pos=match.index+match[0].indexOf(">")+1;
    const label=match[1][0]==="h"?"Heading":match[1]==="em"?"Highlighted heading":"Text";
    add(pos,pos+text.length,text,label);
  }
  for(const match of html.matchAll(/<img\b[^>]*>/g)){
    if(!/class="(?:product-photo|factory-photo-image)"|src="assets\/factory-|fetchpriority="high"/.test(match[0]))continue;
    for(const attr of ["src","alt"]){
      const value=new RegExp('\\b'+attr+'="([^"]*)"').exec(match[0]);
      if(!value)continue;
      const pos=match.index+value.index+attr.length+2;
      add(pos,pos+value[1].length,value[1],attr==="src"?"Image":"Image description",attr==="src"?"image":"text");
    }
  }
  // Quote labels are derived from the same edited product text.
  const bindings=[];
  const cards=[...html.matchAll(/<article class="product"[\s\S]*?<\/article>/g)];
  for(const c of cards){
    const members=fields.filter(f=>{const s=spans.find(s=>s.key===f.key);return s.start>=c.index&&s.end<c.index+c[0].length});
    const name=members.find(f=>f.label==="Heading");
    if(!name)continue;
    const specs=members.filter(f=>f.label==="Text");
    for(const m of html.matchAll(/<option value="[^"]+" data-unit="[^"]+">([^<]+)<\/option>/g)){
      if(!decode(m[1]).startsWith(seed[name.key]))continue;
      if(!specs.every(f=>decode(m[1]).includes(seed[f.key])))continue;
      bindings.push({key:name.key,replace:seed[name.key],start:m.index+m[0].indexOf(">")+1,end:m.index+m[0].lastIndexOf("<"),specs:specs.map(f=>({key:f.key,replace:seed[f.key]})),original:decode(m[1])});
    }
  }
  return {fields,seed,spans,bindings,html};
}
export function renderContent(template, values) {
  const escape=s=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const edits=template.spans.map(s=>({...s,value:values[s.key]===template.seed[s.key]?s.original:escape(values[s.key])}));
  for(const b of template.bindings) {
    let value=b.original.replace(b.replace,values[b.key]);
    for(const s of b.specs) value=value.replace(s.replace,values[s.key]);
    const original=template.html.slice(b.start,b.end);
    edits.push({...b,value:value===b.original?original:escape(value)});
  }
  let result=template.html;
  for(const s of edits.sort((a,b)=>b.start-a.start))result=result.slice(0,s.start)+s.value+result.slice(s.end);
  return result;
}
