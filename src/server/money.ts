// Amounts are integer cents, rates basis points (12.5% = 1250).

export interface LineAmounts {
  quantity: number;
  unitPrice: number;
  discountBp: number;
  taxBp: number;
}

/** A line's subtotal after discount and its tax, each rounded to the cent. */
export function lineAmounts(line: LineAmounts): { subtotal: number; tax: number } {
  const subtotal = Math.round(
    (line.quantity * line.unitPrice * (10000 - line.discountBp)) / 10000,
  );
  const tax = Math.round((subtotal * line.taxBp) / 10000);
  return { subtotal, tax };
}

export function documentTotals(
  lines: { subtotal: number; tax: number }[],
): { untaxed: number; tax: number; total: number } {
  const untaxed = lines.reduce((sum, line) => sum + line.subtotal, 0);
  const tax = lines.reduce((sum, line) => sum + line.tax, 0);
  return { untaxed, tax, total: untaxed + tax };
}

/** "12.50" → 1250. */
export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

/** 20 (percent) → 2000. */
export function toBasisPoints(percent: number): number {
  return Math.round(percent * 100);
}

export type InvoiceStatus =
  | "draft"
  | "open"
  | "partial"
  | "paid"
  | "credited"
  | "posted";

/** What a posted invoice's money says about it. */
export function invoiceStatus(invoice: {
  kind: string;
  state: string;
  total: number;
  paid: number;
  credited: number;
}): { status: InvoiceStatus; due: number } {
  if (invoice.state === "draft") return { status: "draft", due: 0 };
  if (invoice.kind === "credit") return { status: "posted", due: 0 };
  const due = invoice.total - invoice.credited - invoice.paid;
  if (due <= 0)
    return {
      status: invoice.paid === 0 && invoice.credited > 0 ? "credited" : "paid",
      due: 0,
    };
  if (invoice.paid > 0 || invoice.credited > 0) return { status: "partial", due };
  return { status: "open", due };
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
