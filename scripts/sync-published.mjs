import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const origin="https://silken-wipes.preciouslemon32.chatgpt.site";
async function fetchBytes(path,limit){
  const response=await fetch(origin+path,{redirect:"error",signal:AbortSignal.timeout(20000),headers:{"Cache-Control":"no-cache"}});
  if(!response.ok)throw Error("Published content could not be read ("+response.status+")");
  const reader=response.body.getReader();const chunks=[];let size=0;
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw Error("Published file exceeds the size limit")}chunks.push(value)}
  return {bytes:Buffer.concat(chunks),type:response.headers.get("Content-Type")};
}
const {bytes}=await fetchBytes("/published-content.json",250000);
const current=JSON.parse(bytes);
if(current.schema!==1||!Number.isSafeInteger(current.revision)||current.revision<0||!current.values||!Array.isArray(current.images)||current.images.length>150)throw Error("Unrecognized published content");
if(Object.keys(current).some(k=>!["schema","revision","values","images"].includes(k)))throw Error("Unexpected export data");
const products=current.values.__products;
if(!Array.isArray(products)||products.length>50)throw Error("Invalid catalogue export");
for(const [key,value] of Object.entries(current.values))if(key!=="__products"&&(!/^f\d+$/.test(key)||typeof value!=="string"||value.length>900))throw Error("Invalid website text");
const imageMap=new Map();
for(const path of [...new Set(current.images)].sort()){
  if(!/^\/media\/[a-f0-9-]{36}\.(png|jpg|webp)$/.test(path))throw Error("Invalid image reference");
  const {bytes:file,type}=await fetchBytes(path,5*1024*1024);
  const ext=path.split(".").at(-1);
  if(!({png:"image/png",jpg:"image/jpeg",webp:"image/webp"}[ext]===type))throw Error("Unexpected image type");
  const target="assets/editor-"+path.slice("/media/".length);
  await writeFile(target,file);
  imageMap.set(path,target);
}
for(const [key,value] of Object.entries(current.values))if(typeof value==="string"&&imageMap.has(value))current.values[key]=imageMap.get(value);
for(const p of products)if(imageMap.has(p.photo))p.photo=imageMap.get(p.photo);
current.images=[...imageMap.values()];
const text=JSON.stringify(current,null,2)+"\n";
await mkdir("content",{recursive:true});
await writeFile("content/published.json",text);
console.log("Saved published version "+current.revision+". Public content and "+imageMap.size+" images only.");

