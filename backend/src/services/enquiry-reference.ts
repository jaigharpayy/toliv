import { randomInt } from "node:crypto";
import { Prisma } from "@prisma/client";

/** No 0/O, 1/I/L or U, so references survive being read aloud or retyped. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const LENGTH = 8;
const MAX_ATTEMPTS = 5;

/** A random reference such as `TLV-7K3Q9PXM` (30^8 ≈ 656 billion combinations). */
export function generateEnquiryReference(): string {
  let code = "";
  for (let i = 0; i < LENGTH; i += 1) code += ALPHABET[randomInt(ALPHABET.length)];
  return `TLV-${code}`;
}

export const ENQUIRY_REFERENCE_PATTERN = /^TLV-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{8}$/;

function isReferenceCollision(err: unknown): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") return false;
  const target = err.meta?.["target"];
  const text = Array.isArray(target) ? target.join(",") : String(target ?? "");
  return text.includes("reference");
}

/**
 * Runs `create` with a fresh reference, retrying on the (rare) unique-index collision.
 * The database's unique index on `reference` is the real guarantee; the retry only
 * turns a collision into a new attempt instead of an error. Other errors propagate.
 */
export async function withUniqueReference<T>(create: (reference: string) => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    try {
      return await create(generateEnquiryReference());
    } catch (err) {
      if (!isReferenceCollision(err)) throw err;
      lastError = err;
    }
  }
  throw lastError;
}
