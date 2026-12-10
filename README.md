# iSecure Hub

An employee security awareness workspace for iSupport Worldwide. Think. Spot. Secure.

A corporate project for ISMS training requirement for ISO/IEC 27001:2022.

## Run locally

Use Node.js 24 LTS and pnpm 11.25.0. From this directory run:

```sh
npm install --global pnpm@11.25.0
pnpm install --frozen-lockfile
pnpm dev
```

Open **http://127.0.0.1:3000**. Select Alex Rivera for the employee workflow. The other sample accounts hold the unified Administrator role. Use two accounts to exercise the default independent publication review. All local identities, references and learning materials are samples.

The default local launch migrates and seeds a persistent embedded PostgreSQL database in `.state/postgres`. Use one local process per data directory. The client rebuilds on edits. Refresh the browser after a rebuild. The production service uses networked PostgreSQL.

## Development with Docker

Copy `.env.example` to `.env`. Set POSTGRES_PASSWORD to a locally generated alphanumeric secret, for example the output of `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Run `docker compose up --build`. The app binds to host loopback and persists PostgreSQL in a named volume. Stop it with `docker compose down`. The quick-start and Compose use the same port, so run one at a time.

## Commands

| Command                               | Purpose                                                            |
| ------------------------------------- | ------------------------------------------------------------------ |
| pnpm build                            | Strict TypeScript check and optimized React client                 |
| pnpm migrate                          | Apply ordered, transactional migrations using DATABASE_URL         |
| pnpm seed                             | Populate an empty development database when NODE_ENV=development   |
| pnpm test                             | Run domain, authorization and transactional workflow tests         |
| pnpm exec playwright install chromium | Install the browser for UI tests                                   |
| pnpm test:e2e                         | Run a fresh isolated browser workspace on port 3180 after building |
| pnpm start                            | Start the configured production web service                        |
| pnpm worker                           | Run the persistent scheduling and renewal worker                   |

The real-time browser suite takes about ten minutes. BROWSER_EXECUTABLE can point to an installed Chromium browser. TEST_DATABASE_URL selects a fresh, disposable PostgreSQL database for integration tests. The suite requires an empty roster.

## Implemented workflows

- Ten captioned one-minute lessons across five modules, saved playback progress, gated module quizzes, a randomized 20-question final, retry rules, immutable version references, badges and downloadable PDF certificates.
- Independent assessments, employee and department assignments, due dates, expiry and scheduled renewal.
- Versioned policies with department access and acknowledgments. Articles, announcements and tips have a two-person review workflow, scheduled publication and archival.
- Administrative editors for courses, lessons, question banks, roster entries, role assignments, publication revisions and the approved Lighthouse destination.
- Employee, department, domain and completion reporting with first and best scores, CSV export, PDF summaries and audit evidence.
- Entra OIDC adapter and private S3-compatible media adapter with mandatory ClamAV scanning on uploads.

See [redesign and verification](docs/redesign.md), [architecture and permissions](docs/architecture.md), [deployment and recovery](docs/operations.md) and [verification and outstanding work](docs/readiness.md) before a pilot.
