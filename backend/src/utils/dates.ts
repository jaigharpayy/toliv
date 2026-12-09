const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function parseIsoDateUtc(value: string): Date | null {
  if (!ISO_DATE_REGEX.test(value)) return null;
  const parts = value.split("-");
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function isIsoDate(value: string): boolean {
  return parseIsoDateUtc(value) !== null;
}

export function formatIsoDateUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function todayIso(): string {
  return formatIsoDateUtc(new Date());
}

export function nightsBetween(from: string, to: string): number {
  const start = parseIsoDateUtc(from);
  const end = parseIsoDateUtc(to);
  if (!start || !end) return 0;
  return Math.round((end.getTime() - start.getTime()) / MS_PER_DAY);
}

export function listDates(from: string, count: number): string[] {
  const start = parseIsoDateUtc(from);
  if (!start || !Number.isInteger(count) || count < 1) return [];
  const startMs = start.getTime();
  return Array.from({ length: count }, (_, idx) =>
    formatIsoDateUtc(new Date(startMs + idx * MS_PER_DAY)),
  );
}
