import { prisma } from "../db/prisma.js";

const counters: Record<string, number> = {};

async function nextCount(prefix: string): Promise<number> {
  const delegates: Record<string, string> = {
    QT: "quote",
    BK: "booking",
    INV: "invoice",
  };
  const delegate = delegates[prefix];
  if (delegate) {
    const count = (await (prisma as any)[delegate].count()) as number;
    const next = (counters[prefix] ?? count) + 1;
    counters[prefix] = next;
    return next;
  }
  const next = (counters[prefix] ?? 0) + 1;
  counters[prefix] = next;
  return next;
}

export async function nextNumber(prefix: string): Promise<string> {
  const year = new Date().getFullYear().toString().slice(-2);
  const month = String(new Date().getMonth() + 1).padStart(2, "0");
  const seq = await nextCount(prefix);
  return `${prefix}-${year}${month}-${String(seq).padStart(4, "0")}`;
}
