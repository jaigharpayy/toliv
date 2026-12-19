/**
 * Shrinks every property's stored photos to the gallery size (longest edge 1600px, WebP) and
 * regenerates the cover thumbnail. New saves through the admin API already do this; run it once
 * for photos stored before resizing existed. Photos already within the limits are left as is.
 *
 * Local databases only by default. Any other host (for example Atlas) is a production write:
 * it runs only when CONFIRM_PHOTO_BACKFILL equals that host name.
 *
 *   npx tsx prisma/backfill-photo-sizes.ts [--dry-run]
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { buildThumbnail, optimizePhotos } from "../src/services/thumbnail.js";

const DRY_RUN = process.argv.includes("--dry-run");

async function main() {
  const url = process.env["DATABASE_URL"] ?? "";
  const host = /^mongodb(?:\+srv)?:\/\/(?:[^@/]*@)?([^/:?,]+)/.exec(url)?.[1] ?? "";
  const local = host === "127.0.0.1" || host === "localhost";
  if (!local && !DRY_RUN && process.env["CONFIRM_PHOTO_BACKFILL"] !== host) {
    console.error(
      "Refusing to write to a non-local database. Set CONFIRM_PHOTO_BACKFILL to the host name once approved.",
    );
    process.exit(1);
  }

  const prisma = new PrismaClient();
  let before = 0;
  let after = 0;
  try {
    const ids = await prisma.property.findMany({ select: { id: true, slug: true } });
    // One property at a time: each document can hold several MB of photos.
    for (const { id, slug } of ids) {
      const row = await prisma.property.findUnique({ where: { id }, select: { photos: true } });
      if (!row) continue;
      const optimized = await optimizePhotos(row.photos);
      const size = (list: typeof row.photos) => list.reduce((n, p) => n + p.data.length, 0);
      const changed = optimized.some((p, i) => p.data !== row.photos[i]!.data);
      before += size(row.photos);
      after += size(optimized);
      console.log(
        `${slug}: ${(size(row.photos) / 1e6).toFixed(2)} MB -> ${(size(optimized) / 1e6).toFixed(2)} MB${changed ? "" : " (unchanged)"}`,
      );
      if (changed && !DRY_RUN) {
        // Keep updatedAt fresh so versioned image URLs change and browsers fetch the new bytes.
        await prisma.property.update({
          where: { id },
          data: { photos: optimized, thumbnail: await buildThumbnail(optimized) },
        });
      }
    }
    console.log(
      `Total: ${(before / 1e6).toFixed(2)} MB -> ${(after / 1e6).toFixed(2)} MB${DRY_RUN ? " (dry run)" : ""}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
