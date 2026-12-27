import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import site from "../dist/server/index.js";
import { handleWhatsAppEnquiry } from "../worker/whatsapp-enquiry.mjs";
import { createSiteWorker } from "../worker/index.mjs";

const origin = "https://shop.example";
const get = (path, init) => site.fetch(new Request(origin + path, init), {});
const page = await get("/");
const html = await page.text();
assert.equal(page.status, 200);
const policy = page.headers.get("Content-Security-Policy");
for (const rule of ["default-src 'none'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'", "script-src 'self'"]) assert.ok(policy.includes(rule));
assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval/);
assert.equal(page.headers.get("Referrer-Policy"), "no-referrer");
assert.equal(page.headers.get("X-Content-Type-Options"), "nosniff");
assert.equal(page.headers.get("X-Frame-Options"), "DENY");
assert.ok(page.headers.has("Strict-Transport-Security"));
assert.ok(page.headers.has("Permissions-Policy"));
assert.match(html, /<form id="quote-form" method="dialog">/);
assert.doesNotMatch(html, /data-enquiry-api|WHATSAPP_ACCESS_TOKEN|fonts\.googleapis/);
for (const [, attrs] of html.matchAll(/<a\s+([^>]+)>/g)) {
  if (attrs.includes('target="_blank"')) assert.match(attrs, /rel="noopener noreferrer"/);
}
for (const [, name] of html.matchAll(/(?:src|poster|href)="(assets\/[\w.-]+|styles.css|app.js)"/g)) {
  const resource = await get("/" + name);
  assert.equal(resource.status, 200);
  assert.equal(resource.headers.get("Content-Security-Policy"),policy);
  assert.ok(Buffer.from(await resource.arrayBuffer()).equals(await readFile(new URL("../"+name,import.meta.url))),name);
}
for (const [, file] of (await readFile(new URL("../styles.css",import.meta.url),"utf8")).matchAll(/url\("([^"]+)"\)/g)) {
  assert.match(file,/^assets\/[\w.-]+\.woff2$/);
  assert.equal((await get("/"+file)).headers.get("Content-Type"), "font/woff2");
}
assert.equal((await get("/", {method:"POST"})).status,405);
assert.equal((await get("/api/whatsapp-enquiry")).status,404);
const movie = html.match(/<video[^>]*src="([^"]+)"/)[1];
const partial = await get("/"+movie,{headers:{Range:"bytes=12-857"}});
assert.equal(partial.status,206);
assert.ok(Buffer.from(await partial.arrayBuffer()).equals((await readFile(new URL("../"+movie,import.meta.url))).subarray(12,858)));
const stub = createSiteWorker({}, {}, handleWhatsAppEnquiry);
const endpoint = origin + "/api/whatsapp-enquiry";
assert.deepEqual(await (await stub.fetch(new Request(endpoint),{})).json(),{available:false});
const fake = { WHATSAPP_SITE_ORIGIN:origin, WHATSAPP_ACCESS_TOKEN:"test-only", WHATSAPP_PHONE_NUMBER_ID:"123456",
  WHATSAPP_RECIPIENT:"12025550123",WHATSAPP_TEMPLATE_NAME:"sample",WHATSAPP_TEMPLATE_LANGUAGE:"en", WHATSAPP_GRAPH_VERSION:"v1.0", DB:{} };
const submit = (source,body) => stub.fetch(new Request(endpoint,{method:"POST",headers:{Origin:source,"Content-Type":"application/json"},body:JSON.stringify(body)}),fake);
assert.equal((await submit("https://other.example",{})).status,403);
assert.equal((await submit(origin,{})).status,400);
assert.equal((await submit(origin,{business:"x".repeat(5000)})).status,400);
console.log("Passed offline checks for headers, public resources, video ranges, draft-only mode and relay validation.");
