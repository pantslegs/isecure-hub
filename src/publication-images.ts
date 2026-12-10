import sharp from "sharp";
import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { user, type Context } from "./auth.ts";
import { audit } from "./db.ts";
import { check } from "./rules.ts";
import { visible } from "./content.ts";
export function publicationImages(app: FastifyInstance, c: Context) {
  app.post(
    "/api/admin/publication-images",
    { bodyLimit: 6 * 1024 * 1024 },
    async (req) => {
      const actor = user(req, "author");
      const { data } = z
        .object({
          data: z
            .string()
            .max(5600000)
            .regex(/^[A-Za-z0-9+/]+={0,2}$/),
        })
        .strict()
        .parse(req.body);
      const input = Buffer.from(data, "base64");
      check(
        input.length <= 4 * 1024 * 1024,
        400,
        "Choose an image up to 4 MiB.",
      );
      let bytes: Buffer;
      try {
        const decoder = sharp(input, {
          limitInputPixels: 16000000,
          animated: false,
        });
        const info = await decoder.metadata();
        check(
          ["jpeg", "png", "webp"].includes(info.format ?? ""),
          400,
          "Choose a JPEG, PNG or WebP image.",
        );
        bytes = await decoder
          .rotate()
          .resize({
            width: 1920,
            height: 1280,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 85 })
          .toBuffer();
      } catch {
        check(
          false,
          400,
          "The image could not be read. Choose a JPEG, PNG or WebP image up to 16 megapixels.",
        );
      }
      check(bytes.length <= 2097152, 400, "Choose a smaller image.");
      return c.db.tx(async (tx) => {
        const [image] = await tx.rows(
          "INSERT INTO publication_images(bytes,uploaded_by) VALUES($1,$2) RETURNING id",
          [bytes, actor.id],
        );
        await audit(tx, actor.id, "publication.image.upload", image.id, req.id);
        return image;
      });
    },
  );
  app.get("/api/publication-images/:id", async (req, rep) => {
    const p = user(req),
      { id } = z.object({ id: z.uuid() }).parse(req.params);
    const [image] = await c.db.rows(
      `SELECT bytes FROM publication_images WHERE id=$2 AND ($3 OR EXISTS(SELECT 1 FROM publications WHERE image=$2 AND ${visible}))`,
      [p.department, id, p.roles.includes("admin")],
    );
    check(image, 404, "Image unavailable.");
    return rep.type("image/webp").send(image.bytes);
  });
}
