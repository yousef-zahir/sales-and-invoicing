export { formatMoney } from "@/server/format";

/** "2026-11-25" → "Nov 25, 2026". */
export function formatDate(date: string | null | undefined): string {
  if (!date) return "";
  const d = new Date(date.length === 10 ? `${date}T00:00:00Z` : date);
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(d);
}

/** 2000 basis points → "20%". */
export function formatRate(bp: number): string {
  return `${Number((bp / 100).toFixed(2))}%`;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** A number field's value, or NaN when it isn't one. */
export function num(value: string): number {
  return value.trim() === "" ? Number.NaN : Number(value);
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    // zod errors arrive as a JSON list of issues.
    try {
      const issues = JSON.parse(error.message);
      if (Array.isArray(issues) && issues[0]?.message) return issues[0].message;
    } catch {
      // A plain sentence.
    }
    return error.message;
  }
  return "Something went wrong. Try again.";
}
