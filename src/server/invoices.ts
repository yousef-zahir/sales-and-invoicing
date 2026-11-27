import { and, desc, eq, gt, lt, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { db } from "@/db";
import { contacts, invoices, lines, payments, quotes, users } from "@/db/schema";
import { requireActiveContact } from "./contacts";
import { copyLinesStatements, linesOf } from "./lines";
import { addDays, invoiceStatus, toCents, todayIso } from "./money";
import { currentNumber, findQuote, nextNumber, randomToken } from "./quotes";
import { UserError, type Viewer } from "./viewer";

/** Admins see every invoice; everyone else their own. */
export function visibleInvoice(viewer: Viewer) {
  const org = eq(invoices.orgId, viewer.orgId);
  return viewer.admin ? org : and(org, eq(invoices.ownerId, viewer.id));
}

const original = alias(invoices, "original");

const shown = {
  id: invoices.id,
  kind: invoices.kind,
  number: invoices.number,
  state: invoices.state,
  contactId: invoices.contactId,
  contactName: contacts.name,
  ownerEmail: users.email,
  quoteId: invoices.quoteId,
  quoteNumber: quotes.number,
  reversesId: invoices.reversesId,
  reversesNumber: original.number,
  invoiceDate: invoices.invoiceDate,
  dueDate: invoices.dueDate,
  token: invoices.token,
  untaxed: invoices.untaxed,
  tax: invoices.tax,
  total: invoices.total,
  paid: invoices.paid,
  credited: invoices.credited,
};

function selectInvoices() {
  return db
    .select(shown)
    .from(invoices)
    .innerJoin(contacts, eq(contacts.id, invoices.contactId))
    .leftJoin(users, eq(users.id, invoices.ownerId))
    .leftJoin(quotes, eq(quotes.id, invoices.quoteId))
    .leftJoin(original, eq(original.id, invoices.reversesId));
}

type Row = Awaited<ReturnType<typeof selectInvoices>>[number];

function withStatus<T extends Row>(row: T, today = todayIso()) {
  const { status, due } = invoiceStatus(row);
  return { ...row, status, due, overdue: due > 0 && row.dueDate < today };
}

const due = sql`${invoices.total} - ${invoices.credited} - ${invoices.paid}`;

export const listInvoicesInput = z
  .object({ filter: z.enum(["all", "draft", "open", "partial", "paid", "overdue"]).default("all") })
  .strict();

export async function listInvoices(viewer: Viewer, input: z.infer<typeof listInvoicesInput>) {
  const posted = and(eq(invoices.state, "posted"), eq(invoices.kind, "invoice"));
  const filter = {
    all: undefined,
    draft: eq(invoices.state, "draft"),
    open: and(posted, gt(due, 0), eq(invoices.paid, 0), eq(invoices.credited, 0)),
    partial: and(posted, gt(due, 0), sql`(${invoices.paid} > 0 or ${invoices.credited} > 0)`),
    paid: and(posted, sql`${due} <= 0`),
    overdue: and(posted, gt(due, 0), lt(invoices.dueDate, todayIso())),
  }[input.filter];
  const rows = await selectInvoices()
    .where(and(visibleInvoice(viewer), filter))
    .orderBy(desc(invoices.invoiceDate), desc(invoices.createdAt));
  const today = todayIso();
  const shownRows = rows.map((row) => withStatus(row, today));
  return { rows: shownRows, totalDue: shownRows.reduce((sum, row) => sum + row.due, 0) };
}

export async function invoicesOfContact(viewer: Viewer, contactId: string) {
  const rows = await selectInvoices()
    .where(and(visibleInvoice(viewer), eq(invoices.contactId, contactId)))
    .orderBy(desc(invoices.invoiceDate));
  return rows.map((row) => withStatus(row));
}

export async function findInvoice(viewer: Viewer, id: string) {
  const [row] = await selectInvoices().where(and(visibleInvoice(viewer), eq(invoices.id, id)));
  return row ? withStatus(row) : null;
}

export async function getInvoice(viewer: Viewer, id: string) {
  const invoice = await findInvoice(viewer, id);
  if (!invoice) return null;
  const [invoiceLines, invoicePayments, credits] = await Promise.all([
    linesOf(viewer.orgId, id),
    db
      .select({ id: payments.id, amount: payments.amount, date: payments.date, method: payments.method, memo: payments.memo })
      .from(payments)
      .where(and(eq(payments.orgId, viewer.orgId), eq(payments.invoiceId, id)))
      .orderBy(payments.date, payments.createdAt),
    db
      .select({ id: invoices.id, number: invoices.number, state: invoices.state, total: invoices.total })
      .from(invoices)
      .where(and(eq(invoices.orgId, viewer.orgId), eq(invoices.reversesId, id)))
      .orderBy(invoices.createdAt),
  ]);
  return { ...invoice, lines: invoiceLines, payments: invoicePayments, credits };
}

export async function requireDraftInvoice(viewer: Viewer, id: string) {
  const invoice = await findInvoice(viewer, id);
  if (!invoice) throw new UserError("That invoice no longer exists.");
  if (invoice.state !== "draft") throw new UserError("A posted invoice can't change.");
  return invoice;
}

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");

export const createInvoiceInput = z
  .object({ contactId: z.string().uuid("Pick a customer."), invoiceDate: date.optional(), dueDate: date.optional() })
  .strict();

export async function createInvoice(viewer: Viewer, input: z.infer<typeof createInvoiceInput>) {
  await requireActiveContact(viewer, input.contactId);
  const invoiceDate = input.invoiceDate ?? todayIso();
  const dueDate = input.dueDate ?? addDays(invoiceDate, 30);
  if (dueDate < invoiceDate) throw new UserError("The due date is before the invoice date.");
  const [row] = await db
    .insert(invoices)
    .values({ id: crypto.randomUUID(), orgId: viewer.orgId, contactId: input.contactId, ownerId: viewer.id, invoiceDate, dueDate })
    .returning({ id: invoices.id });
  return row!;
}

export const fromQuoteInput = z.object({ quoteId: z.string().uuid() }).strict();

/** A draft invoice with the confirmed order's lines. */
export async function invoiceFromQuote(viewer: Viewer, { quoteId }: z.infer<typeof fromQuoteInput>) {
  const quote = await findQuote(viewer, quoteId);
  if (!quote) throw new UserError("That quotation no longer exists.");
  if (quote.state !== "confirmed") throw new UserError("Confirm the order first.");
  const id = crypto.randomUUID();
  const invoiceDate = todayIso();
  await db.batch([
    db.insert(invoices).values({
      id,
      orgId: viewer.orgId,
      contactId: quote.contactId,
      ownerId: viewer.id,
      quoteId: quote.id,
      invoiceDate,
      dueDate: addDays(invoiceDate, 30),
      untaxed: quote.untaxed,
      tax: quote.tax,
      total: quote.total,
    }),
    ...(await copyLinesStatements(viewer.orgId, quote.id, "invoice", id)),
  ]);
  return { id };
}

export const creditInput = z.object({ invoiceId: z.string().uuid() }).strict();

/** A draft credit note with the invoice's lines, to trim before posting. */
export async function createCreditNote(viewer: Viewer, { invoiceId }: z.infer<typeof creditInput>) {
  const invoice = await findInvoice(viewer, invoiceId);
  if (!invoice) throw new UserError("That invoice no longer exists.");
  if (invoice.kind !== "invoice" || invoice.state !== "posted") throw new UserError("Only a posted invoice can be credited.");
  if (invoice.due <= 0) throw new UserError("Nothing is owed on this invoice.");
  const id = crypto.randomUUID();
  await db.batch([
    db.insert(invoices).values({
      id,
      orgId: viewer.orgId,
      kind: "credit",
      reversesId: invoice.id,
      contactId: invoice.contactId,
      ownerId: viewer.id,
      invoiceDate: todayIso(),
      dueDate: todayIso(),
      untaxed: invoice.untaxed,
      tax: invoice.tax,
      total: invoice.total,
    }),
    ...(await copyLinesStatements(viewer.orgId, invoice.id, "invoice", id)),
  ]);
  return { id };
}

export const datesInput = z.object({ id: z.string().uuid(), invoiceDate: date, dueDate: date }).strict();

export async function saveInvoiceDates(viewer: Viewer, input: z.infer<typeof datesInput>) {
  const invoice = await requireDraftInvoice(viewer, input.id);
  if (input.dueDate < input.invoiceDate) throw new UserError("The due date is before the invoice date.");
  await db.update(invoices).set({ invoiceDate: input.invoiceDate, dueDate: input.dueDate }).where(eq(invoices.id, invoice.id));
}

export const invoiceIdInput = z.object({ id: z.string().uuid() }).strict();

/** Numbers and locks a draft; a credit note also reduces what its invoice is owed. */
export async function postInvoice(viewer: Viewer, { id }: { id: string }) {
  const invoice = await requireDraftInvoice(viewer, id);
  if (invoice.total <= 0) throw new UserError("Add a line first.");
  const credit = invoice.kind === "credit";
  if (credit) {
    const target = invoice.reversesId ? await findInvoice(viewer, invoice.reversesId) : null;
    if (!target) throw new UserError("The credited invoice no longer exists.");
    if (invoice.total > target.due) throw new UserError("The credit note is more than what is still owed.");
  }
  const sequence = credit ? "credit" : "invoice";
  const statements = [
    nextNumber(viewer.orgId, sequence),
    db
      .update(invoices)
      .set({
        state: "posted",
        number: currentNumber(viewer.orgId, sequence, credit ? "CN" : "INV"),
        token: randomToken(),
      })
      .where(and(eq(invoices.id, invoice.id), eq(invoices.state, "draft"))),
  ] as const;
  if (credit && invoice.reversesId) {
    await db.batch([
      ...statements,
      db
        .update(invoices)
        .set({
          credited: sql`(select coalesce(sum(c.total), 0) from ${invoices} c where c.reverses_id = ${invoice.reversesId} and c.state = 'posted')`,
        })
        .where(eq(invoices.id, invoice.reversesId)),
    ]);
  } else {
    await db.batch(statements);
  }
}

export async function deleteDraftInvoice(viewer: Viewer, { id }: { id: string }) {
  const invoice = await requireDraftInvoice(viewer, id);
  await db.batch([
    db.delete(lines).where(and(eq(lines.orgId, viewer.orgId), eq(lines.documentId, invoice.id))),
    db.delete(invoices).where(and(eq(invoices.id, invoice.id), eq(invoices.state, "draft"))),
  ]);
}

export const paymentInput = z
  .object({
    invoiceId: z.string().uuid(),
    amount: z.number().positive("Enter an amount."),
    date,
    method: z.enum(["bank", "cash", "card", "check", "other"]),
    memo: z.string().trim().max(200),
  })
  .strict();

export async function registerPayment(viewer: Viewer, input: z.infer<typeof paymentInput>) {
  const invoice = await findInvoice(viewer, input.invoiceId);
  if (!invoice || invoice.kind !== "invoice" || invoice.state !== "posted")
    throw new UserError("Payments go on posted invoices.");
  const amount = toCents(input.amount);
  if (amount > invoice.due) throw new UserError("That's more than the amount due.");
  await db.batch([
    db.insert(payments).values({
      id: crypto.randomUUID(),
      orgId: viewer.orgId,
      invoiceId: invoice.id,
      amount,
      date: input.date,
      method: input.method,
      memo: input.memo,
      createdBy: viewer.id,
    }),
    db
      .update(invoices)
      .set({ paid: sql`(select coalesce(sum(${payments.amount}), 0) from ${payments} where ${payments.invoiceId} = ${invoice.id})` })
      .where(eq(invoices.id, invoice.id)),
  ]);
}

// The customer's side, by token only.

export async function findInvoiceByToken(token: string) {
  const [row] = await selectInvoices().where(and(eq(invoices.token, token), eq(invoices.state, "posted")));
  if (!row) return null;
  const [org] = await db.select({ orgId: invoices.orgId }).from(invoices).where(eq(invoices.id, row.id));
  const [contact] = await db.select({ address: contacts.address }).from(contacts).where(eq(contacts.id, row.contactId));
  return {
    ...withStatus(row),
    orgId: org!.orgId,
    contactAddress: contact?.address ?? "",
    lines: await linesOf(org!.orgId, row.id),
  };
}
