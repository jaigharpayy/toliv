/**
 * Imports the former hardcoded customer catalogue (prisma/seed-data/catalogue.json) into the
 * `properties` collection as PUBLISHED records. Photos are read from prisma/seed-data/images
 * and stored inline in MongoDB as base64 data URLs; existing records that still point at
 * /images/properties/... have those pointers converted to inline data. Existing slugs are left untouched, so the
 * script is safe to re-run and never overwrites edits made in the portals.
 *
 * Local databases only by default. Importing into any other host (for example Atlas) is a
 * production write: it runs only when CONFIRM_CATALOGUE_IMPORT equals that host name.
 *
 *   DATABASE_URL="mongodb://127.0.0.1:27027/toliv_dev?replicaSet=rs0&directConnection=true" \
 *     SEED_ACTOR_EMAIL=dev.admin@toliv.test npx tsx prisma/seed-catalogue.ts
 */
import "dotenv/config";
import { existsSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PrismaClient, PropertyStatus, Role, type RoomOption } from "@prisma/client";
import { buildThumbnail, optimizePhotos } from "../src/services/thumbnail.js";

interface SeedProperty {
  slug: string;
  name: string;
  locality: string;
  monthlyTier: string;
  monthlyMin: number;
  monthlyMax: number;
  highlights: string[];
  roomOptions: RoomOption[];
  photos: { file: string; alt: string; order: number }[];
}

const IMAGE_DIR = new URL("./seed-data/images/", import.meta.url);
const MIME: Record<string, string> = { jpg: "jpeg", jpeg: "jpeg", png: "png", webp: "webp" };

/** Property photos live in MongoDB as base64 data URLs, never as served files. */
function toDataUrl(file: string): string {
  const mime = MIME[file.split(".").pop()?.toLowerCase() ?? ""];
  if (!mime) throw new Error(`Unsupported image type: ${file}`);
  return `data:image/${mime};base64,${readFileSync(new URL(file, IMAGE_DIR)).toString("base64")}`;
}

// Legacy records pointed at /images/properties/<file>; those files now live only in seed-data.
const LEGACY_PREFIX = "/images/properties/";

// The source catalogue records no zone, and no field may be invented: the zone is the
// published locality itself. Amenities and descriptions were never published per property,
// so none are linked (amenity choices elsewhere are customer preferences only).
const DRY_RUN = process.argv.includes("--dry-run");
const BACKUP = process.argv.find((arg) => arg.startsWith("--backup="))?.slice("--backup=".length);

async function main() {
  const url = process.env["DATABASE_URL"] ?? "";
  const host = /^mongodb(?:\+srv)?:\/\/(?:[^@/]*@)?([^/:?,]+)/.exec(url)?.[1] ?? "";
  const local = host === "127.0.0.1" || host === "localhost";
  // A dry run only reads, so it may inspect any database; real writes need confirmation.
  if (!local && !DRY_RUN && process.env["CONFIRM_CATALOGUE_IMPORT"] !== host) {
    console.error(
      "Refusing to import into a non-local database. Set CONFIRM_CATALOGUE_IMPORT to the host name once the import is approved.",
    );
    process.exit(1);
  }

  const records = JSON.parse(
    readFileSync(new URL("./seed-data/catalogue.json", import.meta.url), "utf8"),
  ) as SeedProperty[];
  const prisma = new PrismaClient();
  try {
    const actorEmail = (process.env["SEED_ACTOR_EMAIL"] ?? "").trim().toLowerCase();
    const actor = await prisma.user.findFirst({
      where: { role: Role.ADMIN, ...(actorEmail ? { email: actorEmail } : {}) },
      select: { id: true },
    });
    if (!actor) throw new Error("No admin account found to record as the creator.");

    const before = await prisma.property.count();
    console.log(`Database properties before: ${before}`);
    if (BACKUP) {
      // Read-only snapshot of the collections this import touches or reads.
      const { writeFileSync } = await import("node:fs");
      const snapshot = {
        takenAt: new Date().toISOString(),
        properties: await prisma.property.findMany(),
        amenities: await prisma.amenity.findMany(),
      };
      writeFileSync(BACKUP, JSON.stringify(snapshot, null, 2), { mode: 0o600 });
      console.log(
        `Backup written: ${snapshot.properties.length} properties, ${snapshot.amenities.length} amenities.`,
      );
    }

    let created = 0;
    let migrated = 0;
    for (const record of records) {
      const missingPhotos = record.photos.filter(
        (photo) => !existsSync(new URL(photo.file, IMAGE_DIR)),
      );
      if (missingPhotos.length)
        throw new Error(
          `${record.slug}: missing image files ${missingPhotos.map((p) => p.file).join(", ")}`,
        );
      const exists = await prisma.property.findUnique({
        where: { slug: record.slug },
        select: { id: true, name: true, photos: true },
      });
      if (exists) {
        // Convert legacy file pointers on this record into inline data; other fields untouched.
        const isLegacy = (p: { data: string; url: string | null }) =>
          !p.data && Boolean(p.url?.startsWith(LEGACY_PREFIX));
        const legacy = exists.photos.filter(isLegacy);
        if (legacy.length) {
          if (DRY_RUN) console.log(`inline ${record.slug}: ${legacy.length} photo pointers`);
          else
            await prisma.property.update({
              where: { id: exists.id },
              data: {
                photos: exists.photos.map((p) =>
                  isLegacy(p)
                    ? { ...p, data: toDataUrl(p.url!.slice(LEGACY_PREFIX.length)), url: null }
                    : p,
                ),
              },
            });
          migrated += 1;
        }
        console.log(
          `skip   ${record.slug} (already present${exists.name !== record.name ? `, different name "${exists.name}"` : ""})`,
        );
        continue;
      }
      if (DRY_RUN) {
        console.log(
          `create ${record.slug}: ${record.name}, ${record.locality}, ${record.roomOptions.join("/")}, INR ${record.monthlyMin}-${record.monthlyMax} ${record.monthlyTier}, ${record.photos.length} photos`,
        );
        created += 1;
        continue;
      }
      const photos = await optimizePhotos(
        record.photos.map((photo) => ({
        id: randomUUID(),
        data: toDataUrl(photo.file),
        url: null,
        alt: photo.alt,
        order: photo.order,
      })),
      );
      await prisma.property.create({
        data: {
          slug: record.slug,
          name: record.name,
          locality: record.locality,
          zone: record.locality,
          roomOptions: record.roomOptions,
          highlights: record.highlights,
          monthlyTier: record.monthlyTier,
          monthlyMin: record.monthlyMin,
          monthlyMax: record.monthlyMax,
          photos,
          thumbnail: await buildThumbnail(photos),
          status: PropertyStatus.PUBLISHED,
          // Only names that say "Coed" evidence the co-living policy; anything else carries the
          // schema default and is flagged for an admin to verify.
          ...(/coed/i.test(record.name)
            ? {}
            : { statusReason: "Review needed: gender policy not published in source catalogue" }),
          createdById: actor.id,
        },
      });
      created += 1;
    }
    console.log(
      `Catalogue import${DRY_RUN ? " (dry run, nothing written)" : ""}: ${created} ${DRY_RUN ? "would be created" : "created"}, ${records.length - created} already present, ${migrated} with file pointers ${DRY_RUN ? "to inline" : "inlined"}.`,
    );
    console.log(`Database properties after: ${await prisma.property.count()}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
