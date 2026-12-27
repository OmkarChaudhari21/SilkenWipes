Founder editor
==============

The public website stays open to everyone. The separate /admin editor requires a ChatGPT sign-in with an email present in the server-side FOUNDER_EDITOR_EMAILS setting. Customer pages contain no sign-in link. An absent allowlist denies all editor requests.

Founders can edit existing page headings, descriptions, catalogue names, sizes and pack information, and replace product and hero/factory images. Quote labels derive from edited catalogue text. New products, new variants, layout changes and code changes still require a source update.

The editor uses D1 binding DB for versioned content and R2 binding BUCKET for uploaded images. Each published version includes the authenticated editor identity and save time. Concurrent saves are checked against the current version. Founders may load earlier versions and publish to restore them. Content remains stored across deployments. Do not insert seed records during schema migrations.

Image uploads accept PNG, JPEG and WebP, capped at 5 MB. SVG, HTML, external image URLs and arbitrary file paths are rejected. Write requests require an approved authenticated identity and a matching Origin. All routes under /api/admin/ and /admin-assets/ check access on the server.

Authentication identity headers must come from Sites dispatch. A plain standalone Worker deployment must not trust caller-provided headers. Use the Sites deployment workflow for this implementation.

Build with node scripts/build-secure.mjs, then run node scripts/check-security.mjs and node scripts/check-admin.mjs. The build includes ordered migrations under dist/drizzle/. Sites applies them before deploying.

Content saved in the editor changes the live database, not source files or GitHub commits. Treat saved versions as business content. Future source changes must preserve field keys or explicitly migrate stored content before changing their mapping. Source publishing must not overwrite database content.

Keep the founder allowlist in runtime secrets. Never embed emails, credentials or account IDs into public assets. To revoke editing access, remove the relevant email from the runtime allowlist and redeploy. Public browsing must stay public.

