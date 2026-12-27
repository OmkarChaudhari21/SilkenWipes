Founder editor, review and GitHub sync
=====================================

The public website is open to customers without signing in. The separate /admin editor requires an account in FOUNDER_EDITOR_EMAILS. The single main admin is the account specified by FOUNDER_REVIEWER_EMAIL. Both settings are runtime secrets. Fail closed when either permission is absent. Identity headers must come from Sites dispatch.

Editors can manage products, variants, images and website copy, then save a draft for review. Saving does not update founder_content, the public homepage or the GitHub export. All five allowed accounts may submit drafts, including the main admin. Only the main admin may approve or reject a saved draft.

The review queue shows author, time, status, a summary of differences from the live website, and a private preview. Approval uses the saved draft's content, not new content supplied with the approval request. Unsaved client edits must first be submitted as a new draft. A draft based on an older published version cannot be approved. Review and submit an updated draft instead.

D1 stores immutable submissions in founder_drafts and published versions in founder_content. Approval is an atomic batch that inserts a published version and marks the corresponding draft approved. A unique draft_id prevents double publication. Repeated approval of an approved draft is idempotent. Rejecting a draft leaves the public version unchanged. Existing published rows remain live after applying the additive migration.

A previous published version can be loaded and submitted as a new draft to request a restore. The restore requires the same main-admin approval. Draft previews and uploads not referenced by the published version are available only to approved editor accounts. R2 stores PNG, JPEG and WebP images up to 5 MB.

GitHub sync
-----------
The GitHub workflow reads /published-content.json every five minutes. That endpoint exports the latest approved founder_content version only. It never reads pending/rejected drafts and does not include editor emails, review notes or audit history.

The workflow uses GitHub's short-lived GITHUB_TOKEN to commit content/published.json and approved uploaded images. It never overwrites application code or forces a push. Scheduling can be delayed. The editor shows the approved version's sync status and an Actions link.

The secure build can restore approved content from the GitHub snapshot when a database has no published version. Live founder_content remains authoritative. Preserve field mappings or migrate stored content when changing the source template.

Verification
------------
node scripts/build-secure.mjs
node scripts/check-security.mjs
node scripts/check-admin.mjs
node scripts/check-sync.mjs

The admin checks use an in-memory SQLite database and the actual migration files. They verify authorization, draft isolation, preview protection, owner-role demotion, sole-admin approval, stale drafts, rejection, idempotency and approved-only exports. The test database helper never runs in the production Worker.

Publish through Sites so trusted authentication headers are supplied by the platform. Migrations under dist/drizzle are applied before deploying. To change the main admin or revoke editor access, update the server-side settings and deploy. Never place real account emails or credentials into public assets.

