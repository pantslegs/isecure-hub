# Deployment and recovery

## Provision

Use managed PostgreSQL, private encrypted object storage, a private malware scanner, a secret manager, a TLS ingress, and separate web and worker containers. Keep all services independent of the developer workstation. Require verified database TLS and encryption at rest, including backups. Restrict ingress to the reverse proxy. Enforce connection, upload and request time limits there. Preserve the public Host and Origin. Forwarded client IPs are deliberately untrusted; apply per-client throttling at the edge. The application also limits authentication and authenticated writes in PostgreSQL.

Build with `docker build --target production -t isecure-hub:release .`. Run `node src/migrate.ts` once with a schema-owner credential. Apply `ops/grants.sql` after provisioning restricted login roles. Keep ownership separate from the runtime. Run the image default command as the web service. Override the worker command with `node src/worker.ts` and replace its HTTP health check with a worker heartbeat check. Inspect worker_state.last_success and alert when stale for more than two minutes. The web probes are /health/live and /health/ready. Allow at least one worker to run continuously. Restrict container writes, drop capabilities and pin releases by image digest.

Bootstrap approved identity records through a controlled operator transaction. Insert a department, insert people with their approved tenant object IDs, then insert authorized grants into grants(person,role). Record actor, approval ticket and changes in audit, and retain independent database operator logs. Use bound parameters in provisioning tooling. Subsequent personnel, role and learning administration are available in the interface.

Register a single-tenant confidential web client with the exact HTTPS callback APP_ORIGIN/auth/callback. Configure tenant MFA and app assignment. Test disabled employees and session revocation. Directory deactivation must be synchronized into the local roster; until automation is connected, administrators must deactivate departing employees in the Hub.

## Configuration

| Variable                                              | Use                                                                                                                                                           |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NODE_ENV                                              | production for web and worker; development for sample seed                                                                                                    |
| APP_ORIGIN, PORT                                      | Exact browser origin and internal listening port (3000 by default)                                                                                            |
| DATABASE_URL                                          | Per-process PostgreSQL credential. Production requires sslmode=verify-full. Install the trusted CA or supply the appropriate sslrootcert connection parameter |
| ENTRA_TENANT_ID, ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET | Single tenant and confidential client credentials                                                                                                             |
| S3_BUCKET, AWS_REGION                                 | Private storage location and region. Prefer workload identity with access limited to learning/                                                                |
| S3_ENDPOINT                                           | Optional approved HTTPS S3-compatible endpoint                                                                                                                |
| CLAMD_SOCKET                                          | Private Unix-domain scanner socket. Set StreamMaxLength to at least 16 MiB. Monitor signature updates                                                         |
| MEDIA_ROOT                                            | Alternative read-only private volume containing operator-vetted media and matching WebVTT. Uploads require S3 and scanner                                     |
| APPROVED_LINK_HOSTS                                   | Comma-separated exact hostnames for approved SharePoint and Lighthouse links                                                                                  |
| POSTGRES_PASSWORD                                     | Development Compose only                                                                                                                                      |
| LOCAL_DATA_DIR, DEV_CONTAINER                         | Local storage location and development-container bind mode                                                                                                    |
| BROWSER_EXECUTABLE, TEST_DATABASE_URL                 | Optional QA browser and isolated integration database                                                                                                         |

Keep secrets outside source and image layers. Use the system administrator screen to set the approved Lighthouse URL. The media library accepts WebM up to 16 MiB, a WebVTT track and trainer-confirmed duration. Restrict direct bucket writes. Use versioning, storage encryption and object lifecycle controls.

## Backups and rollback

Enable encrypted off-host PostgreSQL backups and point-in-time recovery. Include media object versions, configurations and migration history in the restore inventory. Proposed targets for owner approval are a 15-minute recovery point and a four-hour recovery time. Test against realistic volume and network conditions.

In an isolated recovery environment, restore database and media to a consistent point. Keep the worker stopped. Verify schema history and run ops/restore-check.sql. Reconcile roster, completions, certificate counts, acknowledgments, asset hashes and pending jobs against an independent backup manifest. Invalidate restored sessions and auth flows. Test an owned lesson, policy and evidence export, then enable the worker and verify each due job runs once. Record actual recovery time and data loss. Roll back application images only when the prior release supports the current schema. Otherwise use a verified forward fix or the approved coordinated restore procedure.

Monitor HTTP probes, structured error counts, auth denials, job failures, scanner availability, database capacity and object access failures. Forward audit and service events to restricted centralized storage. Confirm diagnostics exclude tokens, answers, names and identity-provider callback query strings at the proxy. Approve evidence retention with security, privacy and HR owners before implementing deletion or anonymization.
