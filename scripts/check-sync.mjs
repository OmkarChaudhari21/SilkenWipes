import { mkdtemp, mkdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { editorTemplate } from "../worker/content.mjs";
import { catalogueSchema, catalogueValues } from "../worker/catalogue.mjs";
const template=editorTemplate(await readFile(new URL("../index.html",import.meta.url),"utf8"));
template.catalogue=catalogueSchema(template);
const data={schema:1,revision:7,values:{...template.seed},images:[]};
data.values.__products=catalogueValues(template,data.values);
const upload="/media/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png";
data.values.__products[0].photo=upload;data.images=[upload];
const icon=await readFile(new URL("../assets/favicon.png",import.meta.url));
const temp=await mkdtemp(join(tmpdir(),"silken-sync-"));
const root=process.cwd(),original=globalThis.fetch;
try{
 await mkdir(join(temp,"assets"));
 process.chdir(temp);
 globalThis.fetch=async url=>{if(url.endsWith(upload))return new Response(icon,{headers:{"Content-Type":"image/png"}});assert.equal(url,"https://silken-wipes.preciouslemon32.chatgpt.site/published-content.json");return Response.json(data)};
 await import("./sync-published.mjs");
 const saved=JSON.parse(await readFile("content/published.json","utf8"));
 const target="assets/editor-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png";
 data.values.__products[0].photo=target;data.images=[target];
 assert.deepEqual(saved,data);
 assert.ok((await readFile(target)).equals(icon));
 assert.deepEqual(Object.keys(saved).sort(),["images","revision","schema","values"]);
 console.log("Passed automatic GitHub snapshot generation using public content only.");
}finally{globalThis.fetch=original;process.chdir(root)}
