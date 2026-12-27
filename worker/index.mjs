// The published build receives only the allowlisted assets. The optional relay
// is included exclusively when running the separate WhatsApp build.
export function createSiteWorker(assets, policy, relay) {
  function decode(encoded, first, end) {
    const fragment = encoded.slice(4 * Math.floor(first / 3), 4 * Math.ceil(end / 3));
    let bytes;
    if (Uint8Array.fromBase64) bytes = Uint8Array.fromBase64(fragment);
    else {
      const raw = atob(fragment);
      bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    }
    return bytes.subarray(first % 3, first % 3 + end - first);
  }
  return {
    async fetch(request, env) {
      const { pathname } = new URL(request.url);
      const headers = new Headers(policy);
      headers.set("Cache-Control", "no-store");
      if (relay && pathname === "/api/whatsapp-enquiry") {
        const result = await relay(request, env);
        result.headers.forEach((value, key) => headers.set(key, value));
        return new Response(result.body, { status: result.status, headers });
      }
      if (request.method !== "GET" && request.method !== "HEAD") {
        headers.set("Allow", "GET, HEAD");
        return new Response(null, { status: 405, headers });
      }
      const path = pathname === "/" ? "/index.html" : pathname;
      if (!Object.hasOwn(assets, path)) return new Response(null, { status: 404, headers });
      const asset = assets[path];
      headers.set("Content-Type", asset.type);
      headers.set("ETag", asset.etag);
      headers.set("Cache-Control", "public, no-cache");
      if (request.headers.get("If-None-Match") === asset.etag) {
        return new Response(null, { status: 304, headers });
      }
      // Allow mobile browsers to seek in the demo without decoding the whole film.
      let start = 0, end = asset.size, status = 200;
      if (asset.type === "video/mp4") {
        headers.set("Accept-Ranges", "bytes");
        const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("Range") || "");
        const match = request.headers.get("If-Range");
        if (range && (range[1] || range[2]) && (!match || match === asset.etag)) {
          start = range[1] ? Number(range[1]) : Math.max(0, asset.size - Number(range[2]));
          if (range[1] && range[2]) end = Math.min(asset.size, Number(range[2]) + 1);
          if (start >= end) {
            headers.set("Content-Range", "bytes */" + asset.size);
            return new Response(null, { status: 416, headers });
          }
          headers.set("Content-Range", "bytes " + start + "-" + (end - 1) + "/" + asset.size);
          status = 206;
        }
      }
      headers.set("Content-Length", String(end - start));
      const data = request.method === "HEAD" ? null : decode(asset.base64, start, end);
      return new Response(data, { status, headers });
    },
  };
}
