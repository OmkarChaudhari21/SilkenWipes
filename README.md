# Silken Wipes

Silken Wipes product catalogue and bulk enquiry website.

## Build locally

Use Node.js 22 or later. Build the static site with `node scripts/build.mjs`, then serve `dist/` with a static web server.

To route quote drafts, copy `.env.example` to `.env` and fill in `SILKEN_WIPES_WHATSAPP_NUMBER` with the country code and `SILKEN_WIPES_ENQUIRY_EMAIL` with the destination address. Build with `node --env-file=.env scripts/build.mjs`. For hosted builds, supply the same variables in the build environment. An unconfigured build is suitable for previewing the layout.

The static site opens WhatsApp and email drafts. Build the optional WhatsApp Worker with `node --env-file=.env scripts/build-whatsapp-worker.mjs`. See `.env.example` for its settings. The Worker bundle is written to `.scratch/whatsapp-site/dist/server/`.
