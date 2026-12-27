import { mkdir, readFile, writeFile, readdir, cp } from "node:fs/promises";
import { extname } from "node:path";
import { createHash } from "node:crypto";

import { editorTemplate } from "../worker/content.mjs";
const relay = process.argv.includes("--whatsapp");
const root = new URL("../", import.meta.url);
const output = new URL(relay ? ".scratch/whatsapp-site/dist/" : "dist/", root);
const stage = new URL(".scratch/static/", root);
process.argv.push("--stage");
const { published } = await import("./build.mjs");
const types = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png",
  ".woff2": "font/woff2", ".mp4": "video/mp4",
};
const policy = Object.fromEntries((await readFile(new URL("_headers", stage), "utf8"))
  .trim().split(/\r?\n/).slice(1).map(line => {
    const i = line.indexOf(":");
    if (i < 1) throw Error("Invalid header");
    return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
  }));
if (!policy["Content-Security-Policy"]?.includes("frame-ancestors 'none'")) throw Error("Missing framing policy");
const assets = {};
let template;
for (const file of [...published].sort()) {
  if (file === "_headers") continue;
  const type = types[extname(file)];
  if (!type) throw Error("Unexpected public file " + file);
  let bytes = await readFile(new URL(file, stage));
  if (relay && file === "index.html") {
    const tag = '<form id="quote-form" method="dialog">';
    const html = bytes.toString();
    if (!html.includes(tag)) throw Error("Missing quote form");
    bytes = Buffer.from(html.replace(tag, tag.slice(0,-1) + ' data-enquiry-api="/api/whatsapp-enquiry">'));
  }
  if(file==="index.html") template=editorTemplate(bytes.toString());
  const etag = '"' + createHash("sha256").update(bytes).digest("hex") + '"';
  assets["/" + file] = { type, etag, size: bytes.length, base64: bytes.toString("base64") };
}
const handler = await readFile(new URL("worker/index.mjs", root), "utf8");
const api = relay ? await readFile(new URL("worker/whatsapp-enquiry.mjs", root), "utf8") : "";
const args = JSON.stringify(assets) + "," + JSON.stringify(policy) + (relay ? ",handleWhatsAppEnquiry" : "");
await mkdir(output, { recursive: true });
const allowed = new Set(["server", "server/index.js", ".openai", ".openai/hosting.json", "drizzle", "drizzle/0000_founder_content.sql"]);
for (const item of await readdir(output, { recursive: true })) {
  if (!allowed.has(item.replaceAll("\\", "/"))) throw Error("Use a separate empty output for the Worker build.");
}
for (const folder of ["server", ".openai"]) await mkdir(new URL(folder + "/", output), { recursive: true });
const manifest = JSON.parse(await readFile(new URL(".openai/hosting.json", root), "utf8"));
delete manifest.static;
await writeFile(new URL(".openai/hosting.json", output), JSON.stringify(manifest, null, 2) + "\n");
const editor=(await readFile(new URL("worker/editor.mjs",root),"utf8")).replace(/^import[^\n]*\n/,"");
const content=(await readFile(new URL("worker/content.mjs",root),"utf8")).replace(/^import[^\n]*\n/,"");
const adminAssets=Object.fromEntries(await Promise.all([["html","admin/index.html"],["js","admin/editor.js"],["css","admin/editor.css"]].map(async([key,path])=>[key,await readFile(new URL(path,root),"utf8")])));
await cp(new URL("drizzle/",root),new URL("drizzle/",output),{recursive:true});
await writeFile(new URL("server/index.js", output), api + "\n" + handler + "\n" + content + "\n" + editor + "\nexport default founderEditor(createSiteWorker(" + args + ")," + JSON.stringify(adminAssets) + "," + JSON.stringify(template) + "," + JSON.stringify(policy) + ");\n");

console.log("Built site with " + (relay ? "optional relay" : "draft links only") + ".");
