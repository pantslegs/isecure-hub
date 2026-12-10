# Verification and release gates

The original release baseline below is retained for historical context. See [the redesign release notes](redesign.md) for current functionality and verification.

The local learning workflow is available for evaluation. Company-wide deployment requires an infrastructure pilot and security sign-off.

## Verification performed

- Strict TypeScript checking and optimized client build passed.
- Fourteen domain and integration tests passed on embedded PostgreSQL. The original eleven tests also passed against a native PostgreSQL 18.7 server. Tests exercise record ownership, scoring, attempted progression changes, scheduling, restricted policies, session revocation, immutable evidence, PDF authorization and the disabled-upload gate.
- Two Chrome end-to-end scenarios passed. One played all ten videos in real time, failed and retried a quiz, passed the final, reloaded the achievement and verified the administrator report. The other exercised mobile navigation, policy acknowledgment and denied report access. The full browser run covered the learning workflow before the final administration additions.
- Ten media assets decoded, sought through the final slide and loaded English captions. Each lasts 60 seconds.
- The dependency audit reported no known advisories in the installed dependency tree. Recheck the lockfile before release.

## Required before employee deployment

1. Validate the Entra tenant, Conditional Access, auth_time claim, token lifetime, deprovisioning and role approval workflow using real test identities.
2. Run the production image, migrations and least-privilege roles in staging. Confirm reverse-proxy headers, request limits, internal network isolation and encrypted connections. Docker was unavailable on the build workstation.
3. Exercise real private storage, workload credentials, scanner timeouts, upload rejection and object cleanup. Validate actual media duration and independent content approval before publication.
4. Replace every development sample with approved company content. Confirm the SharePoint access matrix and authoritative Lighthouse URL.
5. Run a timed backup and restore drill, worker failover, concurrency and representative load tests. Set alert ownership and validate audit forwarding.
6. Review WCAG 2.2 AA keyboard, screen-reader, contrast and caption behavior. Complete an independent authenticated security assessment against OWASP ASVS 5.0 Level 2 and applicable Top 10 risks. The test suite supplies implementation evidence only.
7. Obtain organizational review of Philippine privacy obligations, retention, employee notices, export authorization and segregation of duties. Enable repository secret scanning, review CodeQL and dependency scans, scan the final image and generate its SBOM.

## Remaining scope

Automated directory synchronization, approved email delivery, durable per-user notification read state, configurable retention enforcement, scoped reporting grants, reusable cross-program bank management, richer editorial media, independent question sampling, per-module score thresholds and a complete settings console remain follow-on work. The notification center currently derives assignments, announcements and policy reminders from live records. New course versions reuse existing definitions. Reports support CSV and PDF. Review cadence, observability integrations and disaster recovery require owner configuration. No company endpoint was contacted or configured during development.
