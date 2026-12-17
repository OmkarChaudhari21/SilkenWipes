# Silken Wipes

Silken Wipes product catalogue and bulk enquiry website.

## Build locally

Use Node.js 22 or later. Build the static site with `node scripts/build.mjs`, then serve `dist/` with a static web server.

The live static site opens WhatsApp and email drafts for enquiries. The optional WhatsApp Worker can be built with `node scripts/build-whatsapp-worker.mjs`. Its environment variables are listed in `.env.example`.
