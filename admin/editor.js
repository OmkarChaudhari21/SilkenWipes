"use strict";
const form=document.querySelector("#content-form"), container=document.querySelector("#fields"), status=document.querySelector("#status"), save=document.querySelector("#save"), group=document.querySelector("#group"), history=document.querySelector("#history");
let values,revision,dirty=false,busy=false;
const inputs=new Map();
function message(text){status.textContent=text}
async function api(path,options={}) {
  const res=await fetch(path,{...options,credentials:"same-origin",mode:"same-origin",redirect:"error",cache:"no-store"});
  const data=await res.json();
  if(!res.ok)throw Error(data.error||"Request failed");
  return data;
}
function edited(){dirty=true;save.disabled=false;document.querySelector("#save-note").textContent="You have unpublished changes."}
function filtering(){for(const section of container.children)section.hidden=!!group.value&&section.dataset.group!==group.value}
async function load(version){
  const data=await api("/api/admin/content"+(version===undefined?"":"?revision="+version));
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
        try{const result=await api("/api/admin/image",{method:"POST",headers:{"Content-Type":file.type},body:file});input.value=result.url;values[f.key]=result.url;img.src=result.url;edited();message("Image ready. Publish to use it on the website.")}
        catch(e){message(e.message)}finally{busy=false;save.disabled=!dirty}
      });
    }
  }
  dirty=version!==undefined;save.disabled=!dirty;history.value=version===undefined?String(data.revision):String(version);
  document.querySelector("#save-note").textContent=dirty?"Review this earlier version, then publish to restore it.":"You are viewing the latest published version.";
  filtering();message(dirty?"Earlier version loaded for review.":"Ready to edit.");
}
group.addEventListener("change",filtering);
document.querySelector("#reload").addEventListener("click",()=>{if(busy)return;if(dirty&&!confirm("Discard unpublished changes and reload?"))return;load().catch(e=>message(e.message))});
document.querySelector("#load-history").addEventListener("click",()=>{if(busy)return;if(dirty&&!confirm("Discard unpublished changes and load this version?"))return;load(Number(history.value)).catch(e=>message(e.message))});
form.addEventListener("submit",async e=>{
  e.preventDefault();if(busy||!dirty)return;
  if(!form.reportValidity())return;
  if(!confirm("Publish these changes to the public Silken Wipes website?"))return;
  busy=true;save.disabled=true;message("Publishing…");
  try{await api("/api/admin/content",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({revision,values})});await load();message("Published successfully. Your website is updated.")}
  catch(e){message(e.message)}
  finally{busy=false;save.disabled=!dirty}
});
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
load().catch(e=>message(e.message));

