"use strict";
const form=document.querySelector("#content-form"), container=document.querySelector("#fields"), status=document.querySelector("#status"), save=document.querySelector("#save"), group=document.querySelector("#group"), history=document.querySelector("#history");
let values,revision,dirty=false,busy=false,canApprove=false,selectedDraft=null;
const inputs=new Map();
const productBox=document.querySelector("#products");
function key(){return "product-"+crypto.randomUUID()}
async function syncStatus(){const label=document.querySelector("#github-status");try{const state=await api("/api/admin/sync");label.textContent=state.state==="synced"?"GitHub is up to date with published version "+state.revision+".":state.state==="pending"?"GitHub sync pending. Automatic checks run every five minutes; GitHub may take longer.":"GitHub sync could not be checked. Review the sync activity for errors."}catch{label.textContent="GitHub sync could not be checked. Review the sync activity."}}
document.querySelector("#check-sync").addEventListener("click",syncStatus);
function message(text){status.textContent=text}
async function api(path,options={}) {
  const res=await fetch(path,{...options,credentials:"same-origin",mode:"same-origin",redirect:"error",cache:"no-store"});
  const data=await res.json();
  if(!res.ok)throw Error(data.error||"Request failed");
  return data;
}
function edited(){dirty=true;save.disabled=false;document.querySelector("#save-note").textContent="You have unsaved draft changes.";updateReviewActions()}
function filtering(){for(const section of container.children)section.hidden=!!group.value&&section.dataset.group!==group.value}
async function load(version,draftId){
  const data=await api(draftId?"/api/admin/drafts/"+draftId:"/api/admin/content"+(version===undefined?"":"?revision="+version));
  canApprove=data.canApprove===true;selectedDraft=data.draft||null;
  document.querySelector("#review-role").textContent=canApprove?"You are the main admin and final approver. Review a saved draft before publishing.":"You can edit and submit drafts. Only the main admin can approve publication.";
  values=data.values;revision=data.currentRevision;inputs.clear();container.replaceChildren();
  document.querySelector("#editor-identity").textContent="Signed in as "+data.email;
  group.replaceChildren(new Option("All sections",""));history.replaceChildren(new Option("Original website",0));
  for(const row of data.history)history.append(new Option("Version "+row.revision+" · "+new Date(row.saved_at).toLocaleString()+" · "+row.editor_email,row.revision));
  const sections=new Map();
  for(const f of data.fields){
    if(!sections.has(f.group)){
      const section=document.createElement("section");section.className="editor-section";section.dataset.group=f.group;
      const h=document.createElement("h2");h.textContent=f.group;section.append(h);container.append(section);sections.set(f.group,section);
      group.append(new Option(f.group,f.group));
    }
    const label=document.createElement("label");label.className="editor-field";
    const title=document.createElement("span");title.textContent=f.label;label.append(title);
    const input=document.createElement(f.type==="image"?"input":"textarea");
    input.id=f.key;input.maxLength=f.max;input.required=true;input.value=values[f.key];
    if(f.type!=="image")input.rows=2;
    else{input.readOnly=true;input.setAttribute("aria-label","Current image path")}
    label.append(input);inputs.set(f.key,input);
    input.addEventListener("input",()=>{values[f.key]=input.value;edited()});
    sections.get(f.group).append(label);
    if(f.type==="image"){
      const img=document.createElement("img");img.src=values[f.key].startsWith("assets/")?"/"+values[f.key]:values[f.key];img.alt="Current website image";label.append(img);
      const upload=document.createElement("input");upload.type="file";upload.accept="image/png,image/jpeg,image/webp";upload.setAttribute("aria-label","Replace image");
      label.append(upload);
      upload.addEventListener("change",async()=>{
        const file=upload.files[0];if(!file)return;
        if(file.size>5*1024*1024){message("Choose an image under 5 MB.");upload.value="";return}
        busy=true;save.disabled=true;message("Uploading image…");
        try{const result=await api("/api/admin/image",{method:"POST",headers:{"Content-Type":file.type},body:file});input.value=result.url;values[f.key]=result.url;img.src=result.url;edited();message("Image ready. Save a draft and request approval to use it.")}
        catch(e){message(e.message)}finally{busy=false;save.disabled=!dirty}
      });
    }
  }
  dirty=version!==undefined;save.disabled=!dirty;history.value=version===undefined?String(data.revision):String(version);
  document.querySelector("#save-note").textContent=dirty?"Save a draft to request restoring this version.":selectedDraft?"Viewing a saved draft. Changes are not live until approved.":"You are viewing the live published version.";
  renderProducts();syncStatus();showReview(data);refreshDrafts().catch(()=>{});
  filtering();message(dirty?"Earlier version loaded. Save a draft for approval.":selectedDraft?"Draft loaded for review.":"Ready to edit.");
}
group.addEventListener("change",filtering);
document.querySelector("#reload").addEventListener("click",()=>{if(busy)return;if(dirty&&!confirm("Discard unpublished changes and reload?"))return;load().catch(e=>message(e.message))});
document.querySelector("#load-history").addEventListener("click",()=>{if(busy)return;if(dirty&&!confirm("Discard unpublished changes and load this version?"))return;load(Number(history.value)).catch(e=>message(e.message))});
form.addEventListener("submit",async e=>{
  e.preventDefault();if(busy||!dirty)return;
  if(!form.reportValidity())return;
  if(!confirm("Save this draft for main-admin review? The live website will stay as it is until approval."))return;
  busy=true;save.disabled=true;updateReviewActions();message("Saving draft…");
  try{const result=await api("/api/admin/content",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({revision,values})});await load(undefined,result.draftId);message("Draft saved. It is awaiting main-admin approval. The public website has not changed.")}
  catch(e){message(e.message)}
  finally{busy=false;save.disabled=!dirty;updateReviewActions()}
});
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
load().catch(e=>message(e.message));


function renderProducts(){
  productBox.replaceChildren();
  for(const [index,p] of values.__products.entries()){
    const card=document.createElement("fieldset");card.className="editor-product";
    const legend=document.createElement("legend");legend.textContent=p.name;card.append(legend);
    const inputField=(title,key,max=240)=>{
      const label=document.createElement("label");label.className="editor-field";
      const text=document.createElement("span");text.textContent=title;
      const input=document.createElement("input");input.value=p[key];input.maxLength=max;input.required=key!=="pack";
      input.addEventListener("input",()=>{p[key]=input.value;if(key==="name")legend.textContent=p.name;edited()});
      label.append(text,input);card.append(label);return input;
    };
    inputField("Product name","name",120);
    inputField("Size and paper specification","spec");
    inputField("Pack information (optional)","pack");
    inputField("Image description","alt");
    for(const [title,property,options] of [
      ["Category","category",[["facial","Facial tissue"],["starter","Starter tissue"],["pop-up","Pop-up tissue"],["kitchen","Kitchen roll"]]],
      ["Quote unit","unit",[["pack","Pack"],["cover","Cover"],["box","Box"],["roll","Roll"]]]
    ]){
      const label=document.createElement("label");label.className="editor-field";
      const text=document.createElement("span");text.textContent=title;
      const select=document.createElement("select");for(const [v,label] of options)select.append(new Option(label,v));select.value=p[property];
      select.addEventListener("change",()=>{p[property]=select.value;edited()});
      label.append(text,select);card.append(label);
    }
    const image=document.createElement("img");image.className="editor-product-image";image.src=p.photo.startsWith("assets/")?"/"+p.photo:p.photo;image.alt=p.alt;card.append(image);
    const photo=document.createElement("label");photo.className="editor-field";photo.textContent="Replace product image";
    const upload=document.createElement("input");upload.type="file";upload.accept="image/jpeg,image/png,image/webp";photo.append(upload);card.append(photo);
    upload.addEventListener("change",async()=>{
      const file=upload.files[0];if(!file||busy)return;if(file.size>5*1024*1024){message("Choose an image under 5 MB.");return}
      busy=true;save.disabled=true;message("Uploading image…");
      try{const result=await api("/api/admin/image",{method:"POST",headers:{"Content-Type":file.type},body:file});p.photo=result.url;image.src=result.url;edited();message("Image ready. Save a draft for approval to use it.")}
      catch(e){message(e.message)}finally{busy=false;save.disabled=!dirty}
    });
    const heading=document.createElement("h3");heading.textContent="Pack options";card.append(heading);
    const help=document.createElement("p");help.textContent="For a single option the label may be empty. For multiple options use labels such as 100 pulls or 85 pulls.";card.append(help);
    for(const [i,variant] of p.variants.entries()){
      const row=document.createElement("label");row.className="editor-variant";row.textContent="Option "+(i+1);
      const input=document.createElement("input");input.value=variant.label;input.maxLength=120;input.required=p.variants.length>1;
      input.addEventListener("input",()=>{variant.label=input.value;edited()});
      const remove=document.createElement("button");remove.type="button";remove.textContent="Remove option";remove.disabled=p.variants.length===1;
      remove.addEventListener("click",()=>{if(busy)return;p.variants.splice(i,1);edited();renderProducts()});
      row.append(input,remove);card.append(row);
    }
    const add=document.createElement("button");add.type="button";add.className="button button-outline";add.textContent="Add pack option";add.disabled=p.variants.length>=12;
    add.addEventListener("click",()=>{if(busy)return;p.variants.push({key:key(),label:"New option"});edited();renderProducts()});card.append(add);
    const controls=document.createElement("div");controls.className="editor-product-actions";
    for(const [label,offset] of [["Move up",-1],["Move down",1]]){
      const button=document.createElement("button");button.type="button";button.textContent=label;button.disabled=index+offset<0||index+offset>=values.__products.length;
      button.addEventListener("click",()=>{if(busy)return;const list=values.__products;[list[index],list[index+offset]]=[list[index+offset],list[index]];edited();renderProducts()});controls.append(button);
    }
    const remove=document.createElement("button");remove.type="button";remove.textContent="Remove product";remove.className="button button-outline";
    remove.addEventListener("click",()=>{if(busy||!confirm("Remove "+p.name+" in this draft? The owner must approve before it disappears from the website."))return;values.__products.splice(index,1);edited();renderProducts()});controls.append(remove);
    card.append(controls);productBox.append(card);
  }
  document.querySelector("#add-product").disabled=values.__products.length>=50;
}
document.querySelector("#add-product").addEventListener("click",()=>{
  if(busy||!values)return;
  const id=key();values.__products.push({id,name:"New product",category:"facial",unit:"pack",spec:"",pack:"",alt:"Product photo",photo:values.__products[0]?.photo||"assets/soft-facial-27x27-cutout.webp",variants:[{key:id,label:""}]});
  edited();renderProducts();productBox.lastElementChild.scrollIntoView({behavior:"smooth",block:"start"});
});

function updateReviewActions(){
  const pending=selectedDraft?.state==="pending";
  const approve=document.querySelector("#approve"),reject=document.querySelector("#reject");
  approve.hidden=reject.hidden=!canApprove||!pending;
  approve.disabled=busy||dirty||!pending||selectedDraft.base_revision!==revision;
  reject.disabled=busy||!pending;
}
function showReview(data){
  const box=document.querySelector("#review-summary");box.hidden=!selectedDraft;
  const changes=document.querySelector("#review-changes");changes.replaceChildren();
  if(selectedDraft){
    const stale=selectedDraft.base_revision!==revision;
    document.querySelector("#draft-details").textContent="Draft "+selectedDraft.id+" · "+selectedDraft.state+" · "+selectedDraft.editor_email+" · "+new Date(selectedDraft.saved_at).toLocaleString()+(stale?" · The live version has changed. Review and save an updated draft before approval.":"");
    document.querySelector("#draft-preview").href="/api/admin/preview?draft="+selectedDraft.id;
    for(const change of data.changes||[]){
      const item=document.createElement("div");item.className="review-change";
      const title=document.createElement("strong");title.textContent=change.label;
      const before=document.createElement("p");before.textContent="Live — "+change.before;
      const after=document.createElement("p");after.textContent="Draft — "+change.after;
      item.append(title,before,after);changes.append(item);
    }
    if(!changes.children.length){const note=document.createElement("p");note.textContent="No differences from the live website.";changes.append(note)}
  }
  updateReviewActions();
}
async function refreshDrafts(){
  const result=await api("/api/admin/drafts");
  const list=document.querySelector("#draft-list");list.replaceChildren();
  for(const draft of result.drafts){
    const row=document.createElement("div");row.className="review-draft";
    const info=document.createElement("p");info.textContent="Draft "+draft.id+" · "+draft.state+" · "+draft.editor_email+" · "+new Date(draft.saved_at).toLocaleString();
    if(draft.review_note)info.textContent+=" · "+draft.review_note;
    const open=document.createElement("button");open.type="button";open.className="button button-outline";open.textContent="Review draft";
    open.addEventListener("click",()=>{if(busy)return;if(dirty&&!confirm("Discard unsaved changes and open this draft?"))return;load(undefined,draft.id).catch(e=>message(e.message))});
    row.append(info,open);list.append(row);
  }
  if(!result.drafts.length){const note=document.createElement("p");note.textContent="No drafts submitted yet.";list.append(note)}
}
document.querySelector("#refresh-drafts").addEventListener("click",()=>refreshDrafts().catch(e=>message(e.message)));
for(const action of ["approve","reject"]){
  document.querySelector("#"+action).addEventListener("click",async()=>{
    if(busy||!canApprove||!selectedDraft||selectedDraft.state!=="pending")return;
    if(action==="approve"&&dirty){message("Save your revisions as a new draft before approval.");return}
    if(!confirm(action==="approve"?"Approve this saved draft and publish it to the live website?":"Reject this draft? It will not be published."))return;
    busy=true;save.disabled=true;updateReviewActions();
    try{
      const id=selectedDraft.id;
      await api("/api/admin/drafts/"+id+"/"+action,{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
      await load();
      message(action==="approve"?"Approved and published. GitHub will sync the approved version automatically.":"Draft rejected. The public website has not changed.");
    }catch(e){message(e.message)}
    finally{busy=false;save.disabled=!dirty;updateReviewActions()}
  });
}
