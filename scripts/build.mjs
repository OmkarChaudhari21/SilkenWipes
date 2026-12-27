import { copyFile, lstat, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const source = new URL("../", import.meta.url);
const output = new URL(process.argv.includes("--stage") ? ".scratch/static/" : "dist/", source);
let html = await readFile(new URL("index.html", source), "utf8");
const whatsappNumber = process.env.SILKEN_WIPES_WHATSAPP_NUMBER?.trim();
const enquiryEmail = process.env.SILKEN_WIPES_ENQUIRY_EMAIL?.trim();

if (whatsappNumber) {
  if (!/^\+?[1-9]\d{7,14}$/.test(whatsappNumber)) {
    throw new Error("SILKEN_WIPES_WHATSAPP_NUMBER must include the country code and contain only digits, with an optional leading plus.");
  }
  html = html.replaceAll('href="https://wa.me/"', `href="https://wa.me/${whatsappNumber.replace(/^\+/, "")}"`);
}
if (enquiryEmail) {
  if (!/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(enquiryEmail)) {
    throw new Error("SILKEN_WIPES_ENQUIRY_EMAIL must contain a single email address.");
  }
  html = html.replaceAll('href="mailto:"', `href="mailto:${enquiryEmail}"`);
}

export const published = new Set(["index.html", "_headers",
  "assets/dm-sans.woff2", "assets/playfair.woff2", "assets/playfair-italic.woff2", "assets/dmsans-OFL.txt", "assets/playfairdisplay-OFL.txt"]);
if (!(await lstat(new URL("assets/", source))).isDirectory()) throw new Error("Expected an asset directory.");
for (const [, target] of html.matchAll(/\b(?:src|href|poster)="([^"]+)"/g)) {
  if (target.startsWith("#") || /^(?:https:\/\/|mailto:)/.test(target)) continue;
  if (!/^(?:[\w-]+\.(?:js|css)|assets\/[\w.-]+)$/.test(target)) {
    throw new Error(`Unexpected local file reference: ${target}`);
  }
  published.add(target);
}

const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id);
if (new Set(ids).size !== ids.length) throw new Error("The homepage contains duplicate element IDs.");
for (const [, fragment] of html.matchAll(/\bhref="#([^"]+)"/g)) {
  if (!ids.includes(fragment)) throw new Error(`Missing anchor target: #${fragment}`);
}

for (const name of published) {
  if (!(await lstat(new URL(name, source))).isFile()) throw new Error(`Expected a file: ${name}`);
}

await mkdir(output, { recursive: true });
if (!(await lstat(output)).isDirectory()) throw new Error("The build output must be a directory.");

const existing = await readdir(output, { recursive: true, withFileTypes: true });
const outputPath = fileURLToPath(output);
for (const entry of existing) {
  const name = relative(outputPath, resolve(entry.parentPath, entry.name)).split(sep).join("/");
  if (entry.isDirectory() && name === "assets") continue;
  if (entry.isFile() && published.has(name)) continue;
  throw new Error(`Unexpected build output: ${name}. Move it out of dist and rebuild.`);
}

await mkdir(new URL("assets/", output), { recursive: true });
await writeFile(new URL("index.html", output), html);
for (const name of published) {
  if (name !== "index.html") await copyFile(new URL(name, source), new URL(name, output));
}

console.log(`Built ${published.size} public files.`);
