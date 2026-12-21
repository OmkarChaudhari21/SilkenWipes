import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { extname } from "node:path";
import "./build.mjs";

const project = new URL("../", import.meta.url);
const staticOutput = new URL("dist/", project);
const output = new URL(".scratch/whatsapp-site/dist/server/", project);
const mimeTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".webp", "image/webp"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".mp4", "video/mp4"],
]);

const assets = {};
for (const path of (await readdir(staticOutput, { recursive: true })).sort()) {
  const type = mimeTypes.get(extname(path));
  if (!type) continue;
  const name = path.replaceAll("\\", "/");
  let content = await readFile(new URL(name, staticOutput));
  if (name === "index.html") {
    const form = '<form id="quote-form">';
    const html = content.toString("utf8");
    if (!html.includes(form)) throw new Error("Could not configure the direct enquiry form.");
    content = Buffer.from(html.replace(form, '<form id="quote-form" data-enquiry-api="/api/whatsapp-enquiry">'));
  }
  assets[`/${name}`] = { type, base64: content.toString("base64") };
}

const relay = await readFile(new URL("worker/whatsapp-enquiry.mjs", project), "utf8");
const worker = await readFile(new URL("worker/index.mjs", project), "utf8");
const entry = worker.replace('import { handleWhatsAppEnquiry } from "./whatsapp-enquiry.mjs";', "");
await mkdir(output, { recursive: true });
await writeFile(new URL("index.js", output), `${relay}\n${entry}\nexport default createSiteWorker(${JSON.stringify(assets)});\n`);
console.log("Built the WhatsApp-enabled Worker in .scratch/whatsapp-site/dist/server/.");
