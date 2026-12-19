/**
 * Gives every enquiry without a `reference` a fresh unique one (TLV-XXXXXXXX). New enquiries get
 * theirs from the API. Run this BEFORE `prisma db push` adds the unique index: MongoDB unique
 * indexes treat a missing field as null, so two enquiries without a reference would block it.
 *
 * Local databases only by default. Any other host (for example Atlas) is a production write:
 * it runs only when CONFIRM_REFERENCE_BACKFILL equals that host name.
 *
 *   npx tsx prisma/backfill-enquiry-references.ts [--dry-run]
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { generateEnquiryReference } from "../src/services/enquiry-reference.js";

const DRY_RUN = process.argv.includes("--dry-run");

async function main() {
  const url = process.env["DATABASE_URL"] ?? "";
  const host = /^mongodb(?:\+srv)?:\/\/(?:[^@/]*@)?([^/:?,]+)/.exec(url)?.[1] ?? "";
  const local = host === "127.0.0.1" || host === "localhost";
  if (!local && !DRY_RUN && process.env["CONFIRM_REFERENCE_BACKFILL"] !== host) {
    console.error(
      "Refusing to write to a non-local database. Set CONFIRM_REFERENCE_BACKFILL to the host name once approved.",
    );
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    // Raw query: Prisma's `reference: null` filter does not match documents missing the field.
    const raw = (await prisma.enquiry.findRaw({
      filter: { $or: [{ reference: { $exists: false } }, { reference: null }] },
      options: { projection: { _id: 1 } },
    })) as unknown as Array<{ _id: { $oid: string } }>;

    const existing = await prisma.enquiry.findMany({
      where: { reference: { not: null } },
      select: { reference: true },
    });
    const used = new Set(existing.map((e) => e.reference));

    console.log(`${raw.length} enquiries need a reference${DRY_RUN ? " (dry run)" : ""}.`);
    for (const doc of raw) {
      let reference = generateEnquiryReference();
      while (used.has(reference)) reference = generateEnquiryReference();
      used.add(reference);
      if (!DRY_RUN) {
        await prisma.enquiry.update({ where: { id: doc._id.$oid }, data: { reference } });
      }
      console.log(`${doc._id.$oid} -> ${reference}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
