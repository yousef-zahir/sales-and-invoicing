import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { GatewayRefusalError, integrationStatus, sendEmail } from "@every-app/sdk/server";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { getCompany } from "@/server/company";
import * as invoices from "@/server/invoices";
import * as lines from "@/server/lines";
import { formatMoney } from "@/server/format";
import * as quotes from "@/server/quotes";
import { UserError } from "@/server/viewer";
import { viewerMiddleware } from "./viewer";

const idInput = z.object({ id: z.string().uuid() }).strict();

function linkFor(path: string): string {
  return new URL(path, getRequest().url).href;
}

async function emailReady(): Promise<boolean> {
  try {
    return (await integrationStatus({ env, provider: "email" })).ready;
  } catch {
    return false;
  }
}

// Quotations

export const listQuotes = createServerFn()
  .middleware([viewerMiddleware])
  .validator((data: unknown) => quotes.listQuotesInput.parse(data ?? {}))
  .handler(({ data, context: { viewer } }) => quotes.listQuotes(viewer, data));

export const getQuote = createServerFn()
  .middleware([viewerMiddleware])
  .validator((data: unknown) => idInput.parse(data))
  .handler(async ({ data, context: { viewer } }) => {
    const quote = await quotes.getQuote(viewer, data.id);
    if (!quote) throw notFound();
    const { token, ...rest } = quote;
    const shared = token && quote.state !== "draft";
    return {
      ...rest,
      link: shared ? linkFor(`/q/${token}`) : null,
      canEmail: shared && quote.state === "sent" ? await emailReady() : false,
    };
  });

export const createQuote = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => quotes.createQuoteInput.parse(data))
  .handler(({ data, context: { viewer } }) => quotes.createQuote(viewer, data));

export const saveQuoteDetails = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => quotes.quoteDetailsInput.parse(data))
  .handler(({ data, context: { viewer } }) => quotes.saveQuoteDetails(viewer, data));

export const quoteAction = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => quotes.quoteActionInput.parse(data))
  .handler(({ data, context: { viewer } }) => quotes.quoteAction(viewer, data));

export const emailQuote = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => idInput.parse(data))
  .handler(async ({ data, context: { viewer } }) => {
    const quote = await quotes.findQuote(viewer, data.id);
    if (!quote || quote.state !== "sent" || !quote.token) throw new UserError("Send the quotation first.");
    if (!quote.contactEmail) throw new UserError("The customer has no email address.");
    const company = await getCompany(viewer.orgId);
    const from = company.name || "Us";
    try {
      await sendEmail({
        env,
        message: {
          to: [quote.contactEmail],
          subject: `Quotation ${quote.number} from ${from}`,
          text: [
            `Hello ${quote.contactName},`,
            "",
            `Quotation ${quote.number} for ${formatMoney(quote.total, company.currency)} is ready. It is valid until ${quote.validUntil}.`,
            "",
            `View and answer it here: ${linkFor(`/q/${quote.token}`)}`,
            "",
            from,
          ].join("\n"),
        },
      });
    } catch (error) {
      if (error instanceof GatewayRefusalError) throw new UserError(error.message);
      throw error;
    }
    return { to: quote.contactEmail };
  });

const quoteLine = lines.lineInput;

export const saveQuoteLine = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => quoteLine.parse(data))
  .handler(async ({ data, context: { viewer } }) => {
    await quotes.requireDraft(viewer, data.documentId);
    await lines.saveLine(viewer, "quote", data);
  });

export const removeQuoteLine = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => lines.removeLineInput.parse(data))
  .handler(async ({ data, context: { viewer } }) => {
    await quotes.requireDraft(viewer, data.documentId);
    await lines.removeLine(viewer, "quote", data);
  });

// Invoices

export const listInvoices = createServerFn()
  .middleware([viewerMiddleware])
  .validator((data: unknown) => invoices.listInvoicesInput.parse(data ?? {}))
  .handler(({ data, context: { viewer } }) => invoices.listInvoices(viewer, data));

export const getInvoice = createServerFn()
  .middleware([viewerMiddleware])
  .validator((data: unknown) => idInput.parse(data))
  .handler(async ({ data, context: { viewer } }) => {
    const invoice = await invoices.getInvoice(viewer, data.id);
    if (!invoice) throw notFound();
    const { token, ...rest } = invoice;
    return { ...rest, link: token && invoice.state === "posted" ? linkFor(`/i/${token}`) : null };
  });

export const createInvoice = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => invoices.createInvoiceInput.parse(data))
  .handler(({ data, context: { viewer } }) => invoices.createInvoice(viewer, data));

export const invoiceFromQuote = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => invoices.fromQuoteInput.parse(data))
  .handler(({ data, context: { viewer } }) => invoices.invoiceFromQuote(viewer, data));

export const createCreditNote = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => invoices.creditInput.parse(data))
  .handler(({ data, context: { viewer } }) => invoices.createCreditNote(viewer, data));

export const saveInvoiceDates = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => invoices.datesInput.parse(data))
  .handler(({ data, context: { viewer } }) => invoices.saveInvoiceDates(viewer, data));

export const postInvoice = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => invoices.invoiceIdInput.parse(data))
  .handler(({ data, context: { viewer } }) => invoices.postInvoice(viewer, data));

export const deleteDraftInvoice = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => invoices.invoiceIdInput.parse(data))
  .handler(({ data, context: { viewer } }) => invoices.deleteDraftInvoice(viewer, data));

export const registerPayment = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => invoices.paymentInput.parse(data))
  .handler(({ data, context: { viewer } }) => invoices.registerPayment(viewer, data));

export const saveInvoiceLine = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => quoteLine.parse(data))
  .handler(async ({ data, context: { viewer } }) => {
    await invoices.requireDraftInvoice(viewer, data.documentId);
    await lines.saveLine(viewer, "invoice", data);
  });

export const removeInvoiceLine = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => lines.removeLineInput.parse(data))
  .handler(async ({ data, context: { viewer } }) => {
    await invoices.requireDraftInvoice(viewer, data.documentId);
    await lines.removeLine(viewer, "invoice", data);
  });
