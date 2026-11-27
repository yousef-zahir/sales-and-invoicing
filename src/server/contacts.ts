import { and, asc, count, desc, eq, isNotNull, isNull, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { db } from "@/db";
import { contacts, invoices, opportunities, quotes } from "@/db/schema";
import { UserError, type Viewer } from "./viewer";

export const PAGE_SIZE = 20;

export const listContactsInput = z
  .object({
    q: z.string().trim().max(100).default(""),
    filter: z.enum(["all", "companies", "people", "archived"]).default("all"),
    sort: z.enum(["name", "email", "created"]).default("name"),
    dir: z.enum(["asc", "desc"]).default("asc"),
    page: z.number().int().min(1).default(1),
  })
  .strict();

const parent = alias(contacts, "parent");

export async function listContacts(viewer: Viewer, input: z.infer<typeof listContactsInput>) {
  const term = `%${input.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const where = and(
    eq(contacts.orgId, viewer.orgId),
    input.filter === "archived" ? isNotNull(contacts.archivedAt) : isNull(contacts.archivedAt),
    input.filter === "companies" ? eq(contacts.isCompany, true) : undefined,
    input.filter === "people" ? eq(contacts.isCompany, false) : undefined,
    input.q
      ? or(
          sql`${contacts.name} like ${term} escape '\\'`,
          sql`${contacts.email} like ${term} escape '\\'`,
          sql`${contacts.phone} like ${term} escape '\\'`,
          sql`${parent.name} like ${term} escape '\\'`,
        )
      : undefined,
  );
  const column =
    input.sort === "email" ? contacts.email : input.sort === "created" ? contacts.createdAt : contacts.name;
  const order = input.dir === "asc" ? asc(sql`${column} collate nocase`) : desc(sql`${column} collate nocase`);
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: contacts.id,
        name: contacts.name,
        isCompany: contacts.isCompany,
        email: contacts.email,
        phone: contacts.phone,
        companyName: parent.name,
        archived: sql<boolean>`${contacts.archivedAt} is not null`,
      })
      .from(contacts)
      .leftJoin(parent, eq(parent.id, contacts.companyId))
      .where(where)
      .orderBy(order, asc(contacts.id))
      .limit(PAGE_SIZE)
      .offset((input.page - 1) * PAGE_SIZE),
    db
      .select({ n: count() })
      .from(contacts)
      .leftJoin(parent, eq(parent.id, contacts.companyId))
      .where(where),
  ]);
  return { rows, total: total?.n ?? 0, pageSize: PAGE_SIZE };
}

/** Contacts that may go on a new document. */
export function activeContacts(viewer: Viewer, companiesOnly = false) {
  return db
    .select({ id: contacts.id, name: contacts.name, isCompany: contacts.isCompany })
    .from(contacts)
    .where(
      and(
        eq(contacts.orgId, viewer.orgId),
        isNull(contacts.archivedAt),
        companiesOnly ? eq(contacts.isCompany, true) : undefined,
      ),
    )
    .orderBy(asc(sql`${contacts.name} collate nocase`));
}

/** Throws unless the contact exists in the organization and isn't archived. */
export async function requireActiveContact(viewer: Viewer, id: string) {
  const [row] = await db
    .select({ id: contacts.id, archivedAt: contacts.archivedAt })
    .from(contacts)
    .where(and(eq(contacts.orgId, viewer.orgId), eq(contacts.id, id)));
  if (!row) throw new UserError("Pick a customer.");
  if (row.archivedAt) throw new UserError("That contact is archived.");
}

export async function findContact(viewer: Viewer, id: string) {
  const [row] = await db
    .select({
      id: contacts.id,
      name: contacts.name,
      isCompany: contacts.isCompany,
      companyId: contacts.companyId,
      companyName: parent.name,
      email: contacts.email,
      phone: contacts.phone,
      address: contacts.address,
      archivedAt: contacts.archivedAt,
    })
    .from(contacts)
    .leftJoin(parent, eq(parent.id, contacts.companyId))
    .where(and(eq(contacts.orgId, viewer.orgId), eq(contacts.id, id)));
  return row ?? null;
}

export function listPeopleOf(viewer: Viewer, companyId: string) {
  return db
    .select({ id: contacts.id, name: contacts.name, email: contacts.email })
    .from(contacts)
    .where(and(eq(contacts.orgId, viewer.orgId), eq(contacts.companyId, companyId)))
    .orderBy(asc(contacts.name));
}

export const contactInput = z
  .object({
    id: z.string().uuid().optional(),
    isCompany: z.boolean(),
    name: z.string().trim().min(1, "Give a name.").max(120),
    companyId: z.string().uuid().nullable(),
    email: z.union([z.literal(""), z.string().trim().email("That email doesn't look right.").max(200)]),
    phone: z.string().trim().max(50),
    address: z.string().trim().max(500),
  })
  .strict();

export async function saveContact(viewer: Viewer, { id, ...input }: z.infer<typeof contactInput>) {
  const companyId = input.isCompany ? null : input.companyId;
  if (companyId) {
    const [company] = await db
      .select({ id: contacts.id })
      .from(contacts)
      .where(
        and(
          eq(contacts.orgId, viewer.orgId),
          eq(contacts.id, companyId),
          eq(contacts.isCompany, true),
        ),
      );
    if (!company || companyId === id) throw new UserError("Pick a company.");
  }
  const values = { ...input, companyId };
  if (id) {
    const [row] = await db
      .update(contacts)
      .set(values)
      .where(and(eq(contacts.orgId, viewer.orgId), eq(contacts.id, id)))
      .returning({ id: contacts.id });
    if (!row) throw new UserError("That contact no longer exists.");
    return row;
  }
  const [row] = await db
    .insert(contacts)
    .values({ ...values, id: crypto.randomUUID(), orgId: viewer.orgId, createdBy: viewer.id })
    .returning({ id: contacts.id });
  return row!;
}

export const contactIdInput = z.object({ id: z.string().uuid() }).strict();
export const archiveContactInput = z
  .object({ id: z.string().uuid(), archived: z.boolean() })
  .strict();

export async function archiveContact(viewer: Viewer, input: z.infer<typeof archiveContactInput>) {
  await db
    .update(contacts)
    .set({ archivedAt: input.archived ? new Date().toISOString() : null })
    .where(and(eq(contacts.orgId, viewer.orgId), eq(contacts.id, input.id)));
}

/** Deletes a contact nothing refers to; one on documents is archived instead. */
export async function deleteContact(viewer: Viewer, { id }: { id: string }) {
  const refs = await Promise.all([
    db.select({ n: count() }).from(opportunities).where(and(eq(opportunities.orgId, viewer.orgId), eq(opportunities.contactId, id))),
    db.select({ n: count() }).from(quotes).where(and(eq(quotes.orgId, viewer.orgId), eq(quotes.contactId, id))),
    db.select({ n: count() }).from(invoices).where(and(eq(invoices.orgId, viewer.orgId), eq(invoices.contactId, id))),
    db.select({ n: count() }).from(contacts).where(and(eq(contacts.orgId, viewer.orgId), eq(contacts.companyId, id))),
  ]);
  if (refs.some(([r]) => (r?.n ?? 0) > 0))
    throw new UserError("This contact is used on records. Archive it instead.");
  await db.delete(contacts).where(and(eq(contacts.orgId, viewer.orgId), eq(contacts.id, id)));
}

