/**
 * Imports the former hardcoded customer catalogue (prisma/seed-data/catalogue.json) into the
 * `properties` collection as PUBLISHED records. Existing slugs are left untouched, so the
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

interface SeedProperty {
  slug: string;
  name: string;
  locality: string;
  monthlyTier: string;
  monthlyMin: number;
  monthlyMax: number;
  highlights: string[];
  roomOptions: RoomOption[];
  photos: { url: string; alt: string; order: number }[];
}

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
    for (const record of records) {
      const missingPhotos = record.photos.filter(
        (photo) => !existsSync(new URL(`../../public${photo.url}`, import.meta.url)),
      );
      if (missingPhotos.length)
        throw new Error(
          `${record.slug}: missing image files ${missingPhotos.map((p) => p.url).join(", ")}`,
        );
      const exists = await prisma.property.findUnique({
        where: { slug: record.slug },
        select: { id: true, name: true },
      });
      if (exists) {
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
          photos: record.photos.map((photo) => ({ id: randomUUID(), data: "", ...photo })),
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
      `Catalogue import${DRY_RUN ? " (dry run, nothing written)" : ""}: ${created} ${DRY_RUN ? "would be created" : "created"}, ${records.length - created} already present.`,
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
