import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
// Each browser run owns a new synthetic database, independent of the local workspace.
delete process.env.DATABASE_URL;
process.env.LOCAL_DATA_DIR = await mkdtemp(join(tmpdir(), "isecure-browser-"));
process.env.PORT = "3180";
process.env.APP_ORIGIN = "http://127.0.0.1:3180";
process.env.NODE_ENV = "development";
await import("../src/dev.ts");
