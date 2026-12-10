import { Socket } from "node:net";
import { createHash, randomUUID } from "node:crypto";
import { realpath, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { resolve, sep } from "node:path";
import type { Readable } from "node:stream";
import {
  S3Client,
  HeadObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { z } from "zod";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { audit } from "./db.ts";
import { user, type Context } from "./auth.ts";
import { check, Problem } from "./rules.ts";
const limit = 16 * 1024 * 1024;
export interface PrivateObjects {
  size: (name: string) => Promise<number>;
  read: (name: string, range?: [number, number]) => Promise<Readable>;
  put: (name: string, data: Buffer, type: string) => Promise<void>;
  remove: (name: string) => Promise<void>;
}
export function objectsFromEnvironment(): PrivateObjects | undefined {
  const bucket = process.env.S3_BUCKET;
  if (!bucket) return;
  const endpoint = process.env.S3_ENDPOINT;
  if (endpoint && new URL(endpoint).protocol !== "https:")
    throw Error("Private storage requires HTTPS");
  const s3 = new S3Client({
    endpoint,
    region: process.env.AWS_REGION,
    forcePathStyle: !!endpoint,
  });
  const args = (name: string) => ({ Bucket: bucket, Key: "learning/" + name });
  return {
    async size(name) {
      return (
        (await s3.send(new HeadObjectCommand(args(name)))).ContentLength ?? 0
      );
    },
    async read(name, range) {
      const data = await s3.send(
        new GetObjectCommand({
          ...args(name),
          Range: range ? `bytes=${range[0]}-${range[1]}` : undefined,
        }),
      );
      check(data.Body, 503, "Private media unavailable.");
      return data.Body as Readable;
    },
    async put(name, data, type) {
      await s3.send(
        new PutObjectCommand({
          ...args(name),
          Body: data,
          ContentType: type,
          IfNoneMatch: "*",
        }),
      );
    },
    async remove(name) {
      await s3.send(new DeleteObjectCommand(args(name)));
    },
  };
}
export async function privateFile(c: Context, name: string) {
  check(/^[\w-]+\.(webm|mp4|vtt)$/.test(name), 404, "Media unavailable.");
  if (
    c.objects &&
    (!c.local || !/^lesson-[1-5]-[12]\.(webm|vtt)$/.test(name))
  ) {
    const storage = c.objects;
    return {
      size: await storage.size(name),
      read: (range?: [number, number]) => storage.read(name, range),
    };
  }
  const root = await realpath(c.media),
    file = await realpath(resolve(root, name)).catch(() => null);
  check(file && file.startsWith(root + sep), 404, "Media unavailable.");
  return {
    size: (await stat(file)).size,
    read: async (range?: [number, number]) =>
      createReadStream(
        file,
        range ? { start: range[0], end: range[1] } : undefined,
      ),
  };
}
async function scan(bytes: Buffer) {
  const path = process.env.CLAMD_SOCKET;
  check(path, 503, "The approved scanner is not configured.");
  await new Promise<void>((ok, fail) => {
    const socket = new Socket();
    let reply = "";
    const timeout = setTimeout(
      () => socket.destroy(new Error("timeout")),
      30000,
    );
    socket.once("close", () => clearTimeout(timeout));
    socket.once("error", () =>
      fail(new Problem(503, "The scanner is unavailable.")),
    );
    socket.on("data", (chunk: Buffer) => {
      reply += chunk.toString("utf8");
      if (reply.length > 256) {
        socket.destroy();
        fail(new Problem(503, "Invalid scanner response."));
      } else if (reply.includes("\0")) {
        socket.destroy();
        if (reply === "stream: OK\0") ok();
        else fail(new Problem(422, "The file did not pass scanning."));
      }
    });
    socket.once("close", () =>
      fail(new Problem(503, "The scanner closed before validation.")),
    );
    socket.connect(path, () => {
      socket.write("zINSTREAM\0");
      for (let i = 0; i < bytes.length; i += 65536) {
        const chunk = bytes.subarray(i, i + 65536),
          length = Buffer.alloc(4);
        length.writeUInt32BE(chunk.length);
        socket.write(length);
        socket.write(chunk);
      }
      socket.write(Buffer.alloc(4));
    });
  });
}
export function mediaRoutes(app: FastifyInstance, c: Context) {
  let inFlight = 0;
  app.post(
    "/api/admin/media",
    {
      bodyLimit: 23 * 1024 * 1024,
      onRequest: async (req) => {
        user(req, "train");
        check(
          c.objects && process.env.CLAMD_SOCKET,
          503,
          "Configure approved object storage and malware scanning to enable uploads.",
        );
        check(
          inFlight < 2,
          429,
          "The upload service is busy. Try again shortly.",
        );
        inFlight++;
        (req as typeof req & { counted?: boolean }).counted = true;
      },
      onResponse: async (req) => {
        if ((req as typeof req & { counted?: boolean }).counted) inFlight--;
      },
    },
    async (req) => {
      const p = user(req, "train"),
        v = z
          .object({
            name: z.string().regex(/^[\w .-]{1,100}\.webm$/i),
            title: z.string().trim().min(1).max(180),
            seconds: z.number().int().min(1).max(3600),
            video: z
              .string()
              .max(Math.ceil(limit / 3) * 4)
              .regex(/^[A-Za-z0-9+/]+={0,2}$/),
            captions: z.string().min(8).max(100000),
          })
          .strict()
          .parse(req.body);
      const buf = Buffer.from(v.video, "base64"),
        captions = Buffer.from(v.captions, "utf8");
      check(
        buf.length >= 32 &&
          buf.length <= limit &&
          buf.readUInt32BE(0) === 0x1a45dfa3 &&
          buf.subarray(0, 256).includes(Buffer.from("webm")),
        400,
        "Supply a WebM video up to 16 MiB.",
      );
      check(
        /^WEBVTT(?:\r?\n)/.test(v.captions) &&
          v.captions.includes(" --> ") &&
          !/[<>](?:script|iframe|style)/i.test(v.captions),
        400,
        "Supply a valid WebVTT caption track.",
      );
      await scan(buf);
      await scan(captions);
      const id = randomUUID(),
        asset = id + ".webm",
        track = id + ".vtt",
        objects = c.objects!;
      await objects.put(asset, buf, "video/webm");
      try {
        await objects.put(track, captions, "text/vtt");
        await c.db.tx(async (tx) => {
          await tx.rows(
            "INSERT INTO media_assets(asset,title,seconds,sha256,uploader) VALUES($1,$2,$3,$4,$5)",
            [
              asset,
              v.title,
              v.seconds,
              createHash("sha256").update(buf).digest("hex"),
              p.id,
            ],
          );
          await audit(tx, p.id, "media.register", asset, req.id);
        });
      } catch (err) {
        await Promise.allSettled([
          objects.remove(asset),
          objects.remove(track),
        ]);
        throw err;
      }
      return { asset, seconds: v.seconds };
    },
  );
}

export async function servePrivateMedia(
  c: Context,
  req: FastifyRequest,
  rep: FastifyReply,
  asset: string,
  kind: string,
) {
  const name = kind === "captions" ? asset.replace(/\.[^.]+$/, ".vtt") : asset;
  check(/^[\w-]+\.(webm|mp4|vtt)$/.test(name), 404, "Media unavailable.");
  const file = await privateFile(c, name),
    size = file.size;
  rep
    .type(
      kind === "captions"
        ? "text/vtt"
        : name.endsWith(".webm")
          ? "video/webm"
          : "video/mp4",
    )
    .header("Accept-Ranges", "bytes");
  if (!req.headers.range)
    return rep.header("Content-Length", size).send(await file.read());
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
  if (!range)
    return rep
      .code(416)
      .header("Content-Range", "bytes */" + size)
      .send();
  const first = Number(range[1]),
    last = range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
  if (first > last || first >= size)
    return rep
      .code(416)
      .header("Content-Range", "bytes */" + size)
      .send();
  return rep
    .code(206)
    .header("Content-Length", last - first + 1)
    .header("Content-Range", `bytes ${first}-${last}/${size}`)
    .send(await file.read([first, last]));
}
