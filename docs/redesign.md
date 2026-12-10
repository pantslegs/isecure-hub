# Redesign release

## Upgrade and rollback

Back up PostgreSQL and media and deploy the web and worker from the same revision. Run migrations with the schema-owner account and reapply ops/grants.sql before starting either service. Migration 004 consolidates existing privileged grants into Administrator and invalidates their sessions. Review the affected roster before rollout because an existing editor gains the full administrative capability set. Employee records, attempts and previous course versions stay intact. The Auditor grant retains organization-wide evidence access. Take a backup before migration; rolling back these permission changes requires recovering the original grants and deploying the compatible application version.

## Editorial workflow

The old form required summary, owner, category and body even for an unfinished draft. Its API applied the same validation. Revising a draft inserted another publication row. The new editor accepts partial copy and updates the same draft with an expected edit counter. A stale write receives HTTP 409. Save time comes from PostgreSQL. Preview shows the current text. Submitting for review checks publication completeness. Reviewers approve, publish immediately, or schedule approved revisions from Content Management. Revision of already published content creates a new record and preserves acknowledgments. Independent approval is the initial setting. Administrator settings also support an explicit author-approval workflow.

## Learning, profiles and analytics

Use Training Management to open an existing version and manage its modules, lesson metadata, captions, transcripts, order and private media references. Draft and publish a new version for changed training. Previously issued assignments stay linked to their original version. Media uploads require the approved private storage and scanner configuration.

Settings exposes read-only roster data. Corporate email can be supplied during approved roster provisioning; existing records without one show an unavailable state. Administrative settings govern learning defaults, editorial approval and organization branding. A configured reporting target is managed in Analytics.

Historical trend evidence starts at migration 005. Roster and assignment changes are recorded with their effective database transaction time. Earlier compliance denominators cannot be recovered from today's roster. The trend view explicitly marks missing history. The live period is partial. Completion, assessment scores and new achievements have separate metric definitions. Authorized users can export filtered chart data to CSV, Excel and PDF.

## Production dependencies

The existing Entra, SharePoint, Lighthouse, object-storage and scanning adapters require approved company configuration. Live tenant authentication, actual object uploads and real scanner availability must be verified in staging. Dependency scanning, accessibility review with assistive technology, capacity testing, and an operational restore drill remain release gates. The staged migration check used local development data only.

## Verification performed

The optimized production client and strict TypeScript build passed. Eighteen domain and integration tests passed, including historical trend denominators, literal Excel cells, authorization boundaries, server-side assessment scoring, course-draft concurrency, program version preservation, renewal idempotency, PDF evidence and scheduled publication. A separate upgrade test applied all migrations to development data and preserved assignment, attempt, certificate and acknowledgment counts.

Five Chrome end-to-end scenarios passed. The suite completed all ten videos in real time, failed and retried a module quiz, passed the final examination, verified the administrator report, saved and reopened a partial article draft across logout, rejected a stale draft overwrite, performed independent review and publication, exported filtered Excel analytics, exercised the responsive navigation and carousel, and verified persisted light, dark and reduced-motion preferences. The installed dependency tree reported no known advisories after upgrading the Excel compression library to its patched release.
