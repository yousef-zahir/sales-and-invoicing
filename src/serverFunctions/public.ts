import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getCompany } from "@/server/company";
import { findInvoiceByToken } from "@/server/invoices";
import { todayIso } from "@/server/money";
import { findQuoteByToken } from "@/server/quotes";

// The customer's pages. No member is signed in here: the random token in the
// link is the only key, and only customer-facing fields leave the server.

const tokenInput = z.object({ token: z.string().min(16).max(64) });

function lineView(line: { description: string; quantity: number; unitPrice: number; discountBp: number; taxBp: number; subtotal: number }) {
  const { description, quantity, unitPrice, discountBp, taxBp, subtotal } = line;
  return { description, quantity, unitPrice, discountBp, taxBp, subtotal };
}

function missing(): never {
  throw notFound();
}

export const getPublicQuote = createServerFn()
  .validator((data: unknown) => tokenInput.safeParse(data).data ?? { token: "" })
  .handler(async ({ data }) => {
    const quote = data.token ? await findQuoteByToken(data.token) : null;
    if (!quote) missing();
    const company = await getCompany(quote.orgId);
    return {
      company,
      number: quote.number,
      state: quote.state,
      validUntil: quote.validUntil,
      expired: quote.validUntil < todayIso(),
      signedName: quote.signedName,
      respondedAt: quote.respondedAt,
      customer: { name: quote.contactName, address: quote.contactAddress },
      lines: quote.lines.map(lineView),
      untaxed: quote.untaxed,
      tax: quote.tax,
      total: quote.total,
    };
  });

export const getPublicInvoice = createServerFn()
  .validator((data: unknown) => tokenInput.safeParse(data).data ?? { token: "" })
  .handler(async ({ data }) => {
    const invoice = data.token ? await findInvoiceByToken(data.token) : null;
    if (!invoice) missing();
    const company = await getCompany(invoice.orgId);
    return {
      company,
      kind: invoice.kind,
      number: invoice.number,
      status: invoice.status,
      overdue: invoice.overdue,
      invoiceDate: invoice.invoiceDate,
      dueDate: invoice.dueDate,
      reversesNumber: invoice.reversesNumber,
      customer: { name: invoice.contactName, address: invoice.contactAddress },
      lines: invoice.lines.map(lineView),
      untaxed: invoice.untaxed,
      tax: invoice.tax,
      total: invoice.total,
      paid: invoice.paid,
      credited: invoice.credited,
      due: invoice.due,
    };
  });
