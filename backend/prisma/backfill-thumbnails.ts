/**
 * Regenerates the cover thumbnail of every property from its current photos (the photo with
 * the lowest order). New saves through the admin API do this automatically; run this once for
 * records written before thumbnails existed, or after editing photos outside the API.
 *
 * Local databases only by default. Any other host (for example Atlas) is a production write:
 * it runs only when CONFIRM_THUMBNAIL_BACKFILL equals that host name.
 *
 *   npx tsx prisma/backfill-thumbnails.ts [--dry-run]
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { buildThumbnail } from "../src/services/thumbnail.js";

const DRY_RUN = process.argv.includes("--dry-run");

async function main() {
  const url = process.env["DATABASE_URL"] ?? "";
  const host = /^mongodb(?:\+srv)?:\/\/(?:[^@/]*@)?([^/:?,]+)/.exec(url)?.[1] ?? "";
  const local = host === "127.0.0.1" || host === "localhost";
  if (!local && !DRY_RUN && process.env["CONFIRM_THUMBNAIL_BACKFILL"] !== host) {
    console.error(
      "Refusing to write to a non-local database. Set CONFIRM_THUMBNAIL_BACKFILL to the host name once approved.",
    );
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const ids = await prisma.property.findMany({ select: { id: true } });
    let written = 0;
    let empty = 0;
    // One property at a time: each record can hold up to ~11 MB of inline photos.
    for (const { id } of ids) {
      const row = await prisma.property.findUniqueOrThrow({
        where: { id },
        select: { slug: true, photos: true },
      });
      const thumbnail = await buildThumbnail(row.photos);
      if (!thumbnail) empty += 1;
      const size = thumbnail ? Math.round(thumbnail.data.length / 1024) : 0;
      console.log(`${DRY_RUN ? "would set" : "set"} ${row.slug}: ${thumbnail ? `${size} KB` : "none (no inline cover)"}`);
      if (!DRY_RUN) await prisma.property.update({ where: { id }, data: { thumbnail } });
      written += 1;
    }
    console.log(
      `Thumbnails${DRY_RUN ? " (dry run, nothing written)" : ""}: ${written} properties, ${empty} without an inline cover.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
