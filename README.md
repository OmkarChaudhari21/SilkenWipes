# Silken Wipes

Silken Wipes product catalogue and bulk enquiry website.

## Production build

Use Node.js 22.12 or later. Set `SILKEN_WIPES_WHATSAPP_NUMBER` with the country code and `SILKEN_WIPES_ENQUIRY_EMAIL` with the business inbox. These are public contact destinations included in the rendered page. Keep credentials out of the repository.

For local configuration, copy `.env.example` to `.env` and set the two contact variables. Then run the following in a clean checkout.

```sh
node --env-file=.env scripts/build-secure.mjs
node scripts/check-security.mjs
```

When the build environment provides both contact variables, omit `--env-file=.env`. Without them the build is for layout previews. Deploy the generated Worker at `dist/server/index.js` with the Sites manifest. It serves the public page and assets with response headers from `_headers`. The production build opens WhatsApp and email drafts. It does not include the sending API or a customer database.

## Other build targets

For a static export, use a separate clean checkout and run `node --env-file=.env scripts/build.mjs`. Serve only `dist/`. Verify that the host applies `_headers` on the final domain. Static hosting that ignores this file will omit several response protections.

The optional WhatsApp relay is separate. Build with `node --env-file=.env scripts/build-whatsapp-worker.mjs`. Its output is in `.scratch/whatsapp-site/dist/server/`. It needs a provisioned database with the migration in `worker/migrations/`, the approved WhatsApp template, an exact HTTPS origin and runtime secrets configured on the host. Keep it disabled for the draft-only setup.
