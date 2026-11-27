import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { contacts, counters, invoices, opportunities, quotes, users } from "@/db/schema";
import { requireActiveContact } from "./contacts";
import { linesOf } from "./lines";
import { addDays, todayIso } from "./money";
import { findOpportunity } from "./opportunities";
import { UserError, type Viewer } from "./viewer";

export type QuoteState = "draft" | "sent" | "accepted" | "declined" | "confirmed" | "cancelled";

/** Admins see every quotation; everyone else their own. */
export function visibleQuote(viewer: Viewer) {
  const org = eq(quotes.orgId, viewer.orgId);
  return viewer.admin ? org : and(org, eq(quotes.ownerId, viewer.id));
}

const shown = {
  id: quotes.id,
  number: quotes.number,
  state: quotes.state,
  contactId: quotes.contactId,
  contactName: contacts.name,
  contactEmail: contacts.email,
  opportunityId: quotes.opportunityId,
  opportunityTitle: opportunities.title,
  ownerEmail: users.email,
  validUntil: quotes.validUntil,
  token: quotes.token,
  signedName: quotes.signedName,
  respondedAt: quotes.respondedAt,
  untaxed: quotes.untaxed,
  tax: quotes.tax,
  total: quotes.total,
  createdAt: quotes.createdAt,
};

function selectQuotes() {
  return db
    .select(shown)
    .from(quotes)
    .innerJoin(contacts, eq(contacts.id, quotes.contactId))
    .leftJoin(opportunities, eq(opportunities.id, quotes.opportunityId))
    .leftJoin(users, eq(users.id, quotes.ownerId));
}

export const listQuotesInput = z
  .object({
    state: z.enum(["all", "draft", "sent", "accepted", "declined", "confirmed", "cancelled"]).default("all"),
  })
  .strict();

export function listQuotes(viewer: Viewer, input: z.infer<typeof listQuotesInput>) {
  return selectQuotes()
    .where(and(visibleQuote(viewer), input.state === "all" ? undefined : eq(quotes.state, input.state)))
    .orderBy(desc(quotes.createdAt));
}

export function quotesOfContact(viewer: Viewer, contactId: string) {
  return selectQuotes().where(and(visibleQuote(viewer), eq(quotes.contactId, contactId))).orderBy(desc(quotes.createdAt));
}

export function quotesOfOpportunity(viewer: Viewer, opportunityId: string) {
  return selectQuotes().where(and(visibleQuote(viewer), eq(quotes.opportunityId, opportunityId))).orderBy(desc(quotes.createdAt));
}

export async function findQuote(viewer: Viewer, id: string) {
  const [row] = await selectQuotes().where(and(visibleQuote(viewer), eq(quotes.id, id)));
  return row ?? null;
}

export async function getQuote(viewer: Viewer, id: string) {
  const quote = await findQuote(viewer, id);
  if (!quote) return null;
  const [quoteLines, quoteInvoices] = await Promise.all([
    linesOf(viewer.orgId, id),
    db
      .select({ id: invoices.id, number: invoices.number, state: invoices.state })
      .from(invoices)
      .where(and(eq(invoices.orgId, viewer.orgId), eq(invoices.quoteId, id))),
  ]);
  return { ...quote, lines: quoteLines, invoices: quoteInvoices };
}

/** The statement that takes the next number of a sequence. */
export function nextNumber(orgId: string, name: string) {
  return db
    .insert(counters)
    .values({ orgId, name, value: 1 })
    .onConflictDoUpdate({
      target: [counters.orgId, counters.name],
      set: { value: sql`${counters.value} + 1` },
    });
}

/** The current value of a sequence as `PREFIX-0001`, inside a statement. */
export function currentNumber(orgId: string, name: string, prefix: string) {
  return sql<string>`${prefix} || '-' || printf('%04d', (select ${counters.value} from ${counters} where ${counters.orgId} = ${orgId} and ${counters.name} = ${name}))`;
}

export const createQuoteInput = z
  .object({
    contactId: z.string().uuid("Pick a customer."),
    opportunityId: z.string().uuid().nullable(),
    validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export async function createQuote(viewer: Viewer, input: z.infer<typeof createQuoteInput>) {
  let contactId = input.contactId;
  if (input.opportunityId) {
    const opportunity = await findOpportunity(viewer, input.opportunityId);
    if (!opportunity) throw new UserError("That opportunity no longer exists.");
    contactId = opportunity.contactId;
  }
  await requireActiveContact(viewer, contactId);
  const id = crypto.randomUUID();
  await db.batch([
    nextNumber(viewer.orgId, "quote"),
    db.insert(quotes).values({
      id,
      orgId: viewer.orgId,
      number: currentNumber(viewer.orgId, "quote", "Q"),
      contactId,
      opportunityId: input.opportunityId,
      ownerId: viewer.id,
      validUntil: input.validUntil ?? addDays(todayIso(), 30),
    }),
  ]);
  return { id };
}

export const quoteDetailsInput = z
  .object({ id: z.string().uuid(), validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.") })
  .strict();

export async function saveQuoteDetails(viewer: Viewer, input: z.infer<typeof quoteDetailsInput>) {
  const quote = await requireDraft(viewer, input.id);
  await db.update(quotes).set({ validUntil: input.validUntil }).where(eq(quotes.id, quote.id));
}

export async function requireDraft(viewer: Viewer, id: string) {
  const quote = await findQuote(viewer, id);
  if (!quote) throw new UserError("That quotation no longer exists.");
  if (quote.state !== "draft") throw new UserError("Only a draft quotation can change.");
  return quote;
}

export const quoteActionInput = z
  .object({ id: z.string().uuid(), action: z.enum(["send", "confirm", "cancel", "reset"]) })
  .strict();

const ALLOWED: Record<z.infer<typeof quoteActionInput>["action"], { from: QuoteState[]; to: QuoteState }> = {
  send: { from: ["draft"], to: "sent" },
  confirm: { from: ["draft", "sent", "accepted"], to: "confirmed" },
  cancel: { from: ["draft", "sent", "accepted", "declined", "confirmed"], to: "cancelled" },
  reset: { from: ["cancelled", "declined"], to: "draft" },
};

export async function quoteAction(viewer: Viewer, input: z.infer<typeof quoteActionInput>) {
  const quote = await findQuote(viewer, input.id);
  if (!quote) throw new UserError("That quotation no longer exists.");
  const rule = ALLOWED[input.action];
  if (!rule.from.includes(quote.state as QuoteState))
    throw new UserError("The quotation can't do that in its current state.");
  if (input.action === "send" || input.action === "confirm") {
    if ((await linesOf(viewer.orgId, quote.id)).length === 0) throw new UserError("Add a line first.");
  }
  if (input.action === "cancel" && quote.state === "confirmed") {
    const [invoiced] = await db.select({ id: invoices.id }).from(invoices).where(eq(invoices.quoteId, quote.id)).limit(1);
    if (invoiced) throw new UserError("This order has invoices.");
  }
  const change: Partial<typeof quotes.$inferInsert> = { state: rule.to };
  if (input.action === "send") change.token = quote.token ?? randomToken();
  if (input.action === "reset") Object.assign(change, { token: null, signedName: null, respondedAt: null });
  await db
    .update(quotes)
    .set(change)
    .where(and(eq(quotes.id, quote.id), inArray(quotes.state, rule.from)));
}

export function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// The customer's side, by token only.

export async function findQuoteByToken(token: string) {
  const [row] = await db
    .select({
      id: quotes.id,
      orgId: quotes.orgId,
      number: quotes.number,
      state: quotes.state,
      validUntil: quotes.validUntil,
      signedName: quotes.signedName,
      respondedAt: quotes.respondedAt,
      untaxed: quotes.untaxed,
      tax: quotes.tax,
      total: quotes.total,
      contactName: contacts.name,
      contactAddress: contacts.address,
    })
    .from(quotes)
    .innerJoin(contacts, eq(contacts.id, quotes.contactId))
    .where(and(eq(quotes.token, token)));
  // Drafts and quotations reset to draft have no link.
  if (!row || row.state === "draft") return null;
  return { ...row, lines: await linesOf(row.orgId, row.id) };
}

export const respondInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("accept"), name: z.string().trim().min(1).max(120) }),
  z.object({ action: z.literal("decline") }),
]);

/** null: no quotation has this link. false: it can't be answered now. */
export async function respondToQuote(token: string, input: z.infer<typeof respondInput>) {
  const [row] = await db
    .update(quotes)
    .set({
      state: input.action === "accept" ? "accepted" : "declined",
      signedName: input.action === "accept" ? input.name : null,
      respondedAt: new Date().toISOString(),
    })
    .where(and(eq(quotes.token, token), eq(quotes.state, "sent"), gte(quotes.validUntil, todayIso())))
    .returning({ id: quotes.id });
  if (row) return true;
  const [exists] = await db.select({ id: quotes.id }).from(quotes).where(eq(quotes.token, token));
  return exists ? false : null;
}
