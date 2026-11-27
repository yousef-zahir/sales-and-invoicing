import { describe, expect, it } from "vitest";
import { addDays, documentTotals, invoiceStatus, lineAmounts } from "./money";

describe("line amounts", () => {
  it("applies the discount before tax", () => {
    expect(
      lineAmounts({ quantity: 1, unitPrice: 50000, discountBp: 1000, taxBp: 2000 }),
    ).toEqual({ subtotal: 45000, tax: 9000 });
  });
  it("handles fractional quantities", () => {
    expect(
      lineAmounts({ quantity: 1.5, unitPrice: 333, discountBp: 0, taxBp: 1000 }),
    ).toEqual({ subtotal: 500, tax: 50 });
  });
  it("totals the lines", () => {
    expect(
      documentTotals([
        { subtotal: 240000, tax: 48000 },
        { subtotal: 45000, tax: 9000 },
      ]),
    ).toEqual({ untaxed: 285000, tax: 57000, total: 342000 });
  });
});

describe("invoice status", () => {
  const posted = { kind: "invoice", state: "posted", total: 1000, paid: 0, credited: 0 };
  it("is open, then partial, then paid", () => {
    expect(invoiceStatus(posted)).toEqual({ status: "open", due: 1000 });
    expect(invoiceStatus({ ...posted, paid: 400 })).toEqual({ status: "partial", due: 600 });
    expect(invoiceStatus({ ...posted, paid: 400, credited: 600 })).toEqual({ status: "paid", due: 0 });
  });
  it("counts a credit note against what is owed", () => {
    expect(invoiceStatus({ ...posted, credited: 1000 })).toEqual({ status: "credited", due: 0 });
  });
  it("adds days across months", () => {
    expect(addDays("2026-01-30", 30)).toBe("2026-03-01");
  });
});
