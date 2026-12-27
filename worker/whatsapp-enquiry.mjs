const productDetails = new Map([
  ["soft-facial-27x27-100", ["Soft Facial Tissue · 27 × 27 cm · 15 GSM · 100 pulls", "pack"]],
  ["soft-facial-27x27-85", ["Soft Facial Tissue · 27 × 27 cm · 15 GSM · 85 pulls", "pack"]],
  ["soft-facial-27x27-70", ["Soft Facial Tissue · 27 × 27 cm · 15 GSM · 70 pulls", "pack"]],
  ["hard-facial-27x27-100", ["Hard Facial Tissue · 27 × 27 cm · 17 GSM · 100 pulls", "pack"]],
  ["hard-facial-27x27-85", ["Hard Facial Tissue · 27 × 27 cm · 17 GSM · 85 pulls", "pack"]],
  ["hard-facial-27x27-70", ["Hard Facial Tissue · 27 × 27 cm · 17 GSM · 70 pulls", "pack"]],
  ["soft-facial-27x30-100", ["Soft Facial Tissue · 27 × 30 cm · 15 GSM · 100 pulls", "pack"]],
  ["soft-facial-27x30-85", ["Soft Facial Tissue · 27 × 30 cm · 15 GSM · 85 pulls", "pack"]],
  ["soft-facial-27x30-70", ["Soft Facial Tissue · 27 × 30 cm · 15 GSM · 70 pulls", "pack"]],
  ["starter-22x22", ["Starter Tissue · 22 × 22 cm · 17 GSM · 10 packets per cover · 50 pulls each", "cover"]],
  ["starter-20x20", ["Starter Tissue · 20 × 20 cm · 17 GSM · 10 packets per cover · 40 pulls each", "cover"]],
  ["pop-up-60", ["Pop-Up Tissue · 20 × 10 cm · 17 GSM · 80 packets per box · 60 pulls each", "box"]],
  ["pop-up-40", ["Pop-Up Tissue · 20 × 10 cm · 17 GSM · 60 packets per box · 40 pulls each", "box"]],
  ["kitchen-roll", ["Kitchen Roll · 250 g · 23 GSM · 125 pulls per roll", "roll"]],
  ["tissues", ["Premium tissues", "pack"]],
  ["napkins", ["Table napkins", "pack"]],
  ["rolls", ["Kitchen rolls", "pack"]],
]);
const pluralUnits = { pack: "packs", cover: "covers", box: "boxes", roll: "rolls" };
const businessTypes = new Map([
  ["cafe", "Restaurant or café"],
  ["hotel", "Hotel"],
  ["catering", "Catering"],
  ["retail", "Retail or distribution"],
]);
const enquiryTypes = new Set(["Bulk quote", "Regular supply", "Sample request"]);
const sources = new Set(["Website", "Instagram", "Facebook"]);
const minute = 60_000;
const day = 24 * 60 * minute;
const maxBodyBytes = 4096;

function response(body, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

function configured(env) {
  if (typeof env.WHATSAPP_SITE_ORIGIN !== "string" || !URL.canParse(env.WHATSAPP_SITE_ORIGIN)) return false;
  const site = new URL(env.WHATSAPP_SITE_ORIGIN);
  return Boolean(site.protocol === "https:" && site.origin === env.WHATSAPP_SITE_ORIGIN && env.DB && env.WHATSAPP_ACCESS_TOKEN &&
    /^v\d+\.\d+$/.test(env.WHATSAPP_GRAPH_VERSION) &&
    /^\d+$/.test(env.WHATSAPP_PHONE_NUMBER_ID) &&
    /^[1-9]\d{9,14}$/.test(env.WHATSAPP_RECIPIENT) &&
    /^[a-z][a-z0-9_]*$/.test(env.WHATSAPP_TEMPLATE_NAME) &&
    /^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(env.WHATSAPP_TEMPLATE_LANGUAGE) && env.WHATSAPP_SITE_ORIGIN);
}

function cleanText(value, maxLength) {
  if (value == null) return "";
  if (typeof value !== "string" || value.length > maxLength ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)) {
    throw new Error("Invalid field");
  }
  return value.replace(/\s+/g, " ").trim();
}

async function readEnquiry(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing enquiry");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let body = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBodyBytes) {
      await reader.cancel();
      throw new Error("Enquiry too large");
    }
    body += decoder.decode(value, { stream: true });
  }
  return JSON.parse(body + decoder.decode());
}

function validateEnquiry(input) {
  const reference = cleanText(input?.reference, 24);
  const business = cleanText(input?.business, 90);
  const location = cleanText(input?.location, 85);
  const phone = cleanText(input?.phone, 24);
  const type = input?.type;
  if (!/^SW-[A-Z0-9]{7}$/.test(reference) || !business || !location ||
      !/^\+?[1-9][0-9]{9,14}$/.test(phone) || !enquiryTypes.has(type) ||
      !Array.isArray(input.products) || input.products.length > productDetails.size) return null;

  const selected = new Map();
  for (const item of input.products) {
    if (!Array.isArray(item) || item.length !== 2) return null;
    const [key, count] = item;
    if (!productDetails.has(key) || selected.has(key) ||
        !Number.isInteger(count) || count < 1 || count > 99999) return null;
    selected.set(key, count);
  }

  const products = [...selected].sort().map(([key, count]) => {
    const [name, unit] = productDetails.get(key);
    return `${name}: ${count} ${count === 1 ? unit : pluralUnits[unit]}`;
  });
  const neededBy = cleanText(input.neededBy, 10);
  const notes = cleanText(input.notes, 350);
  if (neededBy && (!/^\d{4}-\d{2}-\d{2}$/.test(neededBy) ||
      !Number.isFinite(Date.parse(neededBy)) || new Date(neededBy).toISOString().slice(0, 10) !== neededBy)) return null;
  const businessType = businessTypes.get(input.businessType);
  if (input.businessType && !businessType) return null;
  const callback = /^\d{10}$/.test(phone) ? `+91${phone}` : `+${phone.replace(/^\+/, "")}`;
  return {
    reference,
    templateValues: [
      reference,
      type,
      businessType ? `${business} (${businessType})` : business,
      location,
      callback,
      products.join(", ") || "Needs help choosing products",
      [/^\d{4}-\d{2}-\d{2}$/.test(neededBy) ? `Needed by ${neededBy}` : "", notes].filter(Boolean).join(" • ") || "None",
      sources.has(input.source) ? input.source : "Website",
    ],
  };
}

async function reserveAttempt(env, request, enquiry) {
  const now = Date.now();
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(env.WHATSAPP_ACCESS_TOKEN),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sign = async (text) => {
    const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(text)));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  };
  const [originHash, fingerprint] = await Promise.all([
    sign(`client:${request.headers.get("CF-Connecting-IP") ?? "unknown"}`),
    sign(`enquiry:${JSON.stringify(enquiry.templateValues)}`),
  ]);

  const attempt = await env.DB.prepare(`
    INSERT INTO whatsapp_enquiry_attempts (reference, fingerprint, origin_hash, requested_at, state)
    SELECT ?, ?, ?, ?, 'pending'
    WHERE (SELECT COUNT(*) FROM whatsapp_enquiry_attempts WHERE origin_hash = ? AND requested_at >= ?) < 5
    AND (SELECT COUNT(*) FROM whatsapp_enquiry_attempts WHERE requested_at >= ?) < 100
    ON CONFLICT (reference) DO NOTHING
  `).bind(enquiry.reference, fingerprint, originHash, now, originHash, now - 10 * minute, now - day).run();

  if (attempt.meta.changes) return "reserved";
  const prior = await env.DB.prepare(
    "SELECT state, fingerprint FROM whatsapp_enquiry_attempts WHERE reference = ?",
  ).bind(enquiry.reference).first();
  if (!prior) return "rate_limited";
  return prior.fingerprint === fingerprint ? prior.state : "pending";
}

async function sendTemplate(env, templateValues) {
  return fetch(`https://graph.facebook.com/${env.WHATSAPP_GRAPH_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: env.WHATSAPP_RECIPIENT,
      type: "template",
      template: {
        name: env.WHATSAPP_TEMPLATE_NAME,
        language: { code: env.WHATSAPP_TEMPLATE_LANGUAGE },
        components: [{ type: "body", parameters: templateValues.map((text) => ({ type: "text", text })) }],
      },
    }),
    redirect: "error",
    signal: AbortSignal.timeout(9000),
  });
}

export async function handleWhatsAppEnquiry(request, env) {
  const available = configured(env);
  if (request.method === "GET") return response({ available });
  if (request.method !== "POST") return response({ status: "method_not_allowed" }, 405);
  if (!available) return response({ status: "not_sent" }, 503);
  if (new URL(request.url).origin !== env.WHATSAPP_SITE_ORIGIN || request.headers.get("Origin") !== env.WHATSAPP_SITE_ORIGIN) return response({ status: "not_sent" }, 403);
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") {
    return response({ status: "not_sent" }, 415);
  }

  let enquiry;
  try {
    enquiry = validateEnquiry(await readEnquiry(request));
  } catch {
    return response({ status: "not_sent" }, 400);
  }
  if (!enquiry) return response({ status: "not_sent" }, 400);

  try {
    const attempt = await reserveAttempt(env, request, enquiry);
    if (attempt === "accepted") return response({ status: "accepted" });
    if (attempt === "rate_limited") return response({ status: "not_sent" }, 429);
    if (attempt === "pending") return response({ status: "unconfirmed" }, 409);
    if (attempt === "rejected") return response({ status: "not_sent" }, 502);

    const provider = await sendTemplate(env, enquiry.templateValues);
    const result = await provider.json();
    if (provider.status >= 500 || (provider.ok && !result?.messages?.[0]?.id)) {
      return response({ status: "unconfirmed" }, 502);
    }
    const state = provider.ok ? "accepted" : "rejected";
    await env.DB.prepare("UPDATE whatsapp_enquiry_attempts SET state = ? WHERE reference = ?")
      .bind(state, enquiry.reference).run();
    return provider.ok ? response({ status: "accepted" }) : response({ status: "not_sent" }, 502);
  } catch {
    return response({ status: "unconfirmed" }, 503);
  }
}
