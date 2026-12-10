# Architecture and permissions

The React client uses Vite and calls a same-origin Fastify API. This substitution for Next.js keeps authorization, database transactions and the worker in shared TypeScript modules and permits a strict script policy. Native HTML forms, dialogs, video controls and progress elements supply keyboard and screen-reader semantics. CSS implements the responsive design and three theme modes. PostgreSQL queries use bound parameters. Zod validates command bodies. Reporting charts include numeric text.

## Trust boundaries

The browser is untrusted. It supplies answers and media position. The server loads the active roster identity, roles, session expiry, enrollment and content audience on each protected request. Mutations require the configured Origin. The database holds hashed session handles, short-lived one-use OIDC flow records, versioned content, progress, assessment keys, attempts and audit evidence. Directory object IDs identify employees. The Entra adapter validates the single tenant, code exchange, PKCE, state and nonce. MFA belongs to tenant Conditional Access. No access or refresh token is persisted.

Enrollment writes lock the assignment before progression checks, scoring and certificate issuance. A unique partial index allows one open attempt per scope. Answer order and question order are randomized. Submission retries return the original outcome. Elapsed server time limits watch credit. Engagement measurements cannot prove attention. Published training versions have no edit route. A new revision creates new records. The audit, certificate and acknowledgment tables reject updates and deletes.

The publishing worker locks due jobs with SKIP LOCKED. State transition, audit event and job completion share a transaction. Publication references use approved HTTPS hosts. SharePoint independently checks document permissions. Lighthouse receives the employee through a link. Incident details stay outside the Hub. S3 reads pass through authorized lesson routes, including byte ranges. Only trainers and compliance staff can register uploads. The configured Unix-socket scanner must return a clean result for the video and caption track.

## Permission matrix

| Role | Additional capabilities beyond personal employee access |
|---|---|
| Employee | Assigned learning and scores, audience-approved content, personal acknowledgments and certificates |
| Content editor | Preview, draft, revise and submit editorial content across the organization |
| Training administrator | Read protected banks, create versions, manage learning media, assign and renew training |
| Security and compliance administrator | Training administration, content review and publication, policy management, roster eligibility, organization-wide reporting and audit |
| System administrator | Technical settings, explicit grants to other identities and audit |
| Auditor | Organization-wide evidence, employee-level reports and exports, read-only |

These administrative grants are organization-wide. Assign auditor access only to personnel approved for employee-level evidence. Department-scoped auditor roles require additional implementation. Only explicit grants add capabilities. Role changes require a recent session, an approval reference and an independent administrator for changes to one's own privileges. Changing eligibility or grants revokes target sessions.

## Data model

Migrations under migrations/ are authoritative. Programs own versions. Each version owns modules, lessons and questions; final questions retain a module domain. Enrollments bind people to versions. Attempts snapshot randomized options and protected keys. Certificates bind one passed course enrollment to one issuance. Publications use family and revision identifiers; acknowledgments bind a person to an exact published revision. Jobs and renewal relationships supply durable idempotency. Only administrators with training rights may read full version definitions. Production containers omit the local login and sample seed modules.
