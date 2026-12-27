Founder editor and GitHub sync
=============================

The customer website is public. The separate /admin editor requires an approved ChatGPT account. FOUNDER_EDITOR_EMAILS remains a runtime secret and is checked on every editor read/write. Identity headers must come from Sites dispatch.

Founders can add, remove and reorder up to 50 products. Each product has a name, category, specification, pack information, image, quote unit and up to 12 variants. Product and variant identifiers stay fixed when labels change. Quote messages and category filters use the published catalogue. Website headings, descriptions and existing images are also editable.

Publish writes a version to D1 binding DB using an optimistic version check. Earlier versions can be loaded and published again. The site reads published data directly, so catalogue saves do not require a source deployment. R2 binding BUCKET stores PNG, JPEG and WebP images up to 5 MB.

Automatic GitHub syncing
-----------------------
The workflow .github/workflows/sync-published.yml runs on GitHub every five minutes, on manual dispatch, and when its implementation changes. GitHub scheduling may be delayed. It uses the repository's short-lived GITHUB_TOKEN with contents write permission; no GitHub credential is stored in the public site.

The workflow reads /published-content.json, which exports only already-published text, products, public image references and the content revision. It excludes founder accounts and audit records. scripts/sync-published.mjs downloads referenced images from the fixed site origin, checks paths, sizes and types, and saves content/published.json plus assets/editor-UUID images. The workflow commits only those paths. It never overwrites application code or forces a Git push. Failures appear in GitHub Actions and the founder editor offers a sync status check and an Actions link.

The secure build reads content/published.json when present and includes its images, so the repository can reproduce the published content. A live database version remains authoritative. The original source fields are retained for migrating prior editor versions. Preserve field mappings or migrate stored values when changing the website template.

Build and verify
----------------
node scripts/build-secure.mjs
node scripts/check-security.mjs
node scripts/check-admin.mjs
node scripts/check-sync.mjs

Only publish via Sites so the authentication boundary remains valid. Migrations under dist/drizzle are applied by Sites before deployment. To revoke founder access, change the runtime allowlist and redeploy.

GitHub Actions must be enabled with permission to write to main. If the default branch is protected, configure the workflow's branch policy before expecting direct commits. Review scheduled-workflow availability after long periods of repository inactivity.

