import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { founderEditor } from "../worker/editor.mjs";
import { editorTemplate, renderContent } from "../worker/content.mjs";
const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
const template=editorTemplate(html);
assert.equal(renderContent(template,template.seed),html);
assert.equal(template.bindings.length,14);
assert.equal(new Set(template.bindings.map(x=>x.start)).size,14);
const records=[];
const files=new Map();
const DB={prepare(sql){let args;return{bind(...values){args=values;return this},
async first(){if(sql.includes("WHERE revision"))return records.find(r=>r.revision===args[0])||null;return records.at(-1)||null},
async all(){return {results:records.slice(-20).reverse()}},
async run(){const [content,editor_id,editor_email,saved_at,expected]=args;
if(expected!==(records.at(-1)?.revision||0))return {meta:{changes:0}};
const revision=records.length+1;records.push({content,editor_id,editor_email,saved_at,revision});return{meta:{changes:1,last_row_id:revision}}}}}};
const BUCKET={async put(k,v){files.set(k,v)},async head(k){return files.has(k)?{}:null},async get(k){return files.has(k)?{body:files.get(k)}:null}};
const approved=["founder1@example.com","founder2@example.com","founder3@example.com","owner@example.com"];
const env={DB,BUCKET,FOUNDER_EDITOR_EMAILS:approved.join(",")};
const base={async fetch(){return new Response(html)}};
const app=founderEditor(base,{html:"private editor",js:"private code",css:"private css"},template,{});
const origin="https://example.test";
const req=(path,email,body,extra={})=>new Request(origin+path,{method:body===undefined?"GET":"POST",headers:{...(email?{"oai-authenticated-user-id":"uid-"+email,"oai-authenticated-user-email":email}:{}),...(body===undefined?{}:{"Content-Type":"application/json",Origin:origin}),...extra},body:body===undefined?undefined:JSON.stringify(body)});
const call=(path,email,body,extra)=>app.fetch(req(path,email,body,extra),env);
assert.equal((await call("/")).status,200);
assert.match(await (await call("/admin")).text(),/Sign in to edit/);
for(const path of ["/api/admin/content","/admin-assets/editor.js","/api/admin/image"]){
 assert.equal((await call(path)).status,403);
 assert.equal((await call(path,"outsider@example.com")).status,403);
}
for(const email of approved)assert.equal((await call("/admin",email)).status,200);
const owner=approved[3],read=await (await call("/api/admin/content",owner)).json();
assert.equal(read.revision,0);
const values={...read.values};
const heading=template.fields.find(f=>f.label==="Heading"&&f.group==="Catalogue");
values[heading.key]='Example <img src=x onerror=alert(1)>';
assert.equal((await call("/api/admin/content",owner,{revision:0,values},{Origin:"https://other.test"})).status,403);
assert.equal((await call("/api/admin/content",owner,{revision:0,values})).status,200);
const publicHtml=await (await call("/")).text();
assert.ok(publicHtml.includes("Example &lt;img"));
assert.ok(!publicHtml.includes('<img src=x'));
assert.equal((await call("/api/admin/content",approved[0],{revision:0,values})).status,409);
assert.equal((await call("/api/admin/content",owner,{revision:1,values:{...values,extra:"bad"}})).status,400);
const img=template.fields.find(f=>f.type==="image");
assert.equal((await call("/api/admin/content",owner,{revision:1,values:{...values,[img.key]:"https://other.test/pic.jpg"}})).status,400);
assert.equal((await call("/api/admin/content",owner,{revision:1,values:{...values,[img.key]:"/media/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png"}})).status,400);
const prior=await (await call("/api/admin/content?revision=0",owner)).json();
assert.equal(prior.values[heading.key],template.seed[heading.key]);
assert.equal((await call("/api/admin/content",owner,{revision:1,values:prior.values})).status,200);
assert.equal(await (await call("/")).text(),html);
const noConfig=await app.fetch(req("/api/admin/content",owner),{DB,BUCKET});
assert.equal(noConfig.status,403);
console.log("Passed founder allowlist, unauthenticated access, CSRF, concurrent saves, escaped edits, image restrictions, public browsing and restore checks.");
