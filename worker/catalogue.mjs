export function catalogueSchema(template) {
  const decode=s=>s.replace(/&(amp|lt|gt|quot|middot|times|nbsp|#39);/g,(_,k)=>({amp:"&",lt:"<",gt:">",quot:'"',middot:"·",times:"×",nbsp:" ","#39":"'"}[k]));
  const cards=[...template.html.matchAll(/<article class="product"[\s\S]*?<\/article>/g)];
  const productFields=[];
  const products=cards.map((card,i)=>{
    const members=template.fields.filter(f=>{const s=template.spans.find(s=>s.key===f.key);return s.start>=card.index&&s.end<=card.index+card[0].length});
    productFields.push(...members.map(f=>f.key));
    const field=label=>members.find(f=>f.label===label)?.key;
    const text=members.filter(f=>f.label==="Text");
    const pull=/<select id="([^"]+)"/.exec(card[0]);
    const key=/data-product="([^"]+)"/.exec(card[0])?.[1];
    const keys=pull?[...card[0].matchAll(/<option value="([^"]+)"/g)].map(m=>m[1]):[key];
    const originalName=decode(/<h3>([^<]+)<\/h3>/.exec(card[0])[1]);
    const spec=template.seed[text[0]?.key]||"";
    const pack=template.seed[text[1]?.key]||"";
    return {id:pull?pull[1].replace(/^pulls-/,""):key,category:/data-category="([^"]+)"/.exec(card[0])[1],
      name:originalName,spec,pack,photo:template.seed[field("Image")],alt:template.seed[field("Image description")],
      unit:/data-unit="([^"]+)"/.exec(template.html.match(new RegExp('<option value="'+keys[0]+'"[^>]+>'))?.[0]||"")?.[1]||"pack",
      variants:keys.map(k=>({key:k,label:keys.length>1?decode(new RegExp('<option value="'+k+'"[^>]*>([^<]+)').exec(template.html)[1]).split(" · ").at(-1):""})),
      refs:{name:field("Heading"),spec:text[0]?.key,pack:text[1]?.key,photo:field("Image"),alt:field("Image description")}};
  });
  return {products,productFields};
}
export function catalogueValues(template,values) {
  if(Array.isArray(values.__products))return values.__products;
  return template.catalogue.products.map(p=>{
    const result={...p};delete result.refs;
    for(const [key,ref] of Object.entries(p.refs))if(ref)result[key]=values[ref];
    return result;
  });
}
export function validateCatalogue(products,template) {
  if(!Array.isArray(products)||products.length>50)return false;
  const seen=new Set();
  const text=(v,max,empty=false)=>typeof v==="string"&&v.length<=max&&(empty||v.trim())&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(v);
  const image=v=>typeof v==="string"&&(/^(assets\/[\w.-]+\.(png|jpg|webp)|\/media\/[a-f0-9-]{36}\.(png|jpg|webp))$/.test(v));
  for(const p of products){
    if(!p||typeof p!=="object"||!text(p.id,80)||!/^[-a-z0-9]+$/.test(p.id)||seen.has("id:"+p.id))return false;
    seen.add("id:"+p.id);
    if(!["facial","starter","pop-up","kitchen"].includes(p.category)||!["pack","cover","box","roll"].includes(p.unit)||
      !text(p.name,120)||!text(p.spec,240)||!text(p.pack,240,true)||!text(p.alt,240)||!image(p.photo)||
      !Array.isArray(p.variants)||p.variants.length<1||p.variants.length>12)return false;
    for(const v of p.variants){
      if(!v||!text(v.key,100)||!/^[-a-z0-9]+$/.test(v.key)||seen.has("variant:"+v.key)||!text(v.label,120,p.variants.length===1))return false;
      seen.add("variant:"+v.key);
    }
  }
  return true;
}
export function catalogueRender(html,products) {
  const e=s=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const labels=p=>[p.name,p.spec,p.pack].filter(Boolean).join(" · ");
  const cards=products.map(p=>{
    const choose=p.variants.length>1;
    const control=choose?'<label class="product-pulls" for="choose-'+p.id+'"><span>Pack option</span><select id="choose-'+p.id+'">'+p.variants.map(v=>'<option value="'+v.key+'">'+e(v.label)+'</option>').join("")+'</select></label>':"";
    return '<article class="product" data-category="'+p.category+'"><div class="product-photo-frame"><img class="product-photo" src="'+e(p.photo)+'" alt="'+e(p.alt)+'" loading="lazy" decoding="async"><img class="product-backdrop" src="assets/catalogue-studio.jpg" width="1152" height="768" alt="" loading="lazy" decoding="async"></div><h3>'+e(p.name)+'</h3><p class="product-spec">'+e(p.spec)+'</p>'+(p.pack?'<p class="product-pack">'+e(p.pack)+'</p>':"")+control+'<button class="button button-solid js-add" type="button" '+(choose?'data-product-select="choose-'+p.id+'"':'data-product="'+p.variants[0].key+'"')+' aria-label="Add '+e(p.name)+' to quote">Add to quote</button></article>';
  }).join("");
  const start=html.indexOf('<div class="products-grid" id="product-recommendations">');
  const end=html.indexOf('<div class="catalogue-actions">',start);
  if(start<0||end<0)throw Error("Catalogue markers unavailable");
  // The grid closes immediately before the catalogue action bar.
  html=html.slice(0,start)+'<div class="products-grid" id="product-recommendations">'+(cards||'<p>Our catalogue is being updated. Contact us for product information.</p>')+'</div>\n        '+html.slice(end);
  const options=products.flatMap(p=>p.variants.map(v=>'<option value="'+v.key+'" data-unit="'+p.unit+'">'+e([labels(p),v.label].filter(Boolean).join(" · "))+'</option>')).join("");
  html=html.replace(/(<select id="quote-product">)[\s\S]*?(<\/select>)/,(_,a,b)=>a+'<option value="">Choose a product</option>'+options+b);
  return html;
}

