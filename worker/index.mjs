import { handleWhatsAppEnquiry } from "./whatsapp-enquiry.mjs";

export function createSiteWorker(assets) {
  return {
    fetch(request, env) {
      const { pathname } = new URL(request.url);
      if (pathname === "/api/whatsapp-enquiry") return handleWhatsAppEnquiry(request, env);
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
      }

      const asset = assets[pathname === "/" ? "/index.html" : pathname];
      if (!asset) return new Response("Not found", { status: 404 });
      return new Response(request.method === "HEAD" ? null : Uint8Array.from(atob(asset.base64), (char) => char.charCodeAt(0)), {
        headers: {
          "Content-Type": asset.type,
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "strict-origin-when-cross-origin",
        },
      });
    },
  };
}
