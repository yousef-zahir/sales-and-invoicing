import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

// Every row carries the organization from the Gateway's identity (`orgId`),
// and every query filters by it. Money is integer cents; rates are basis
// points (20% = 2000).

const createdAt = () =>
  text("created_at")
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);

/** People the Gateway signed in, keyed by its user id; made on first sight. */
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  orgId: text("org_id").notNull(),
  email: text("email").notNull(),
  createdAt: createdAt(),
});

/** One row per organization: what customers see at the top of documents. */
export const company = sqliteTable("company", {
  orgId: text("org_id").primaryKey(),
  name: text("name").notNull().default(""),
  address: text("address").notNull().default(""),
  currency: text("currency").notNull().default("USD"),
});

export const stages = sqliteTable(
  "stages",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    name: text("name").notNull(),
    sequence: integer("sequence").notNull(),
    probability: integer("probability").notNull().default(10),
  },
  (t) => [index("stages_org").on(t.orgId, t.sequence)],
);

export const contacts = sqliteTable(
  "contacts",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    isCompany: integer("is_company", { mode: "boolean" })
      .notNull()
      .default(false),
    name: text("name").notNull(),
    companyId: text("company_id"),
    email: text("email").notNull().default(""),
    phone: text("phone").notNull().default(""),
    address: text("address").notNull().default(""),
    archivedAt: text("archived_at"),
    createdBy: text("created_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("contacts_org").on(t.orgId, t.name)],
);

export const products = sqliteTable(
  "products",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    unitPrice: integer("unit_price").notNull(),
    taxBp: integer("tax_bp").notNull().default(0),
    archivedAt: text("archived_at"),
    createdAt: createdAt(),
  },
  (t) => [index("products_org").on(t.orgId, t.name)],
);

export const opportunities = sqliteTable(
  "opportunities",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    title: text("title").notNull(),
    contactId: text("contact_id").notNull(),
    ownerId: text("owner_id").notNull(),
    stageId: text("stage_id").notNull(),
    expectedRevenue: integer("expected_revenue").notNull().default(0),
    probability: integer("probability").notNull().default(10),
    expectedClose: text("expected_close"),
    priority: integer("priority").notNull().default(0),
    /** open | won | lost */
    status: text("status").notNull().default("open"),
    lostReason: text("lost_reason"),
    closedAt: text("closed_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("opportunities_org").on(t.orgId, t.status),
    index("opportunities_stage").on(t.stageId),
  ],
);

export const activities = sqliteTable(
  "activities",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    opportunityId: text("opportunity_id").notNull(),
    assigneeId: text("assignee_id").notNull(),
    createdBy: text("created_by").notNull(),
    /** call | meeting | email | todo */
    type: text("type").notNull(),
    summary: text("summary").notNull(),
    dueDate: text("due_date").notNull(),
    /** open | done | cancelled */
    state: text("state").notNull().default("open"),
    note: text("note"),
    closedAt: text("closed_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("activities_opportunity").on(t.opportunityId),
    index("activities_assignee").on(t.orgId, t.assigneeId, t.state),
  ],
);

export const quotes = sqliteTable(
  "quotes",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    number: text("number").notNull(),
    contactId: text("contact_id").notNull(),
    opportunityId: text("opportunity_id"),
    ownerId: text("owner_id").notNull(),
    /** draft | sent | accepted | declined | confirmed | cancelled */
    state: text("state").notNull().default("draft"),
    validUntil: text("valid_until").notNull(),
    token: text("token").unique(),
    signedName: text("signed_name"),
    respondedAt: text("responded_at"),
    untaxed: integer("untaxed").notNull().default(0),
    tax: integer("tax").notNull().default(0),
    total: integer("total").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("quotes_org").on(t.orgId, t.state)],
);

export const invoices = sqliteTable(
  "invoices",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    /** invoice | credit */
    kind: text("kind").notNull().default("invoice"),
    /** Assigned when posted. */
    number: text("number"),
    reversesId: text("reverses_id"),
    quoteId: text("quote_id"),
    contactId: text("contact_id").notNull(),
    ownerId: text("owner_id").notNull(),
    /** draft | posted */
    state: text("state").notNull().default("draft"),
    invoiceDate: text("invoice_date").notNull(),
    dueDate: text("due_date").notNull(),
    token: text("token").unique(),
    untaxed: integer("untaxed").notNull().default(0),
    tax: integer("tax").notNull().default(0),
    total: integer("total").notNull().default(0),
    /** Sum of posted credit notes against this invoice. */
    credited: integer("credited").notNull().default(0),
    /** Sum of its payments. */
    paid: integer("paid").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("invoices_org").on(t.orgId, t.state)],
);

/** Lines of quotations and invoices; price and tax are copied when added. */
export const lines = sqliteTable(
  "lines",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    /** quote | invoice */
    documentType: text("document_type").notNull(),
    documentId: text("document_id").notNull(),
    position: integer("position").notNull(),
    productId: text("product_id"),
    description: text("description").notNull(),
    quantity: real("quantity").notNull(),
    unitPrice: integer("unit_price").notNull(),
    discountBp: integer("discount_bp").notNull().default(0),
    taxBp: integer("tax_bp").notNull().default(0),
    subtotal: integer("subtotal").notNull(),
    tax: integer("tax").notNull(),
  },
  (t) => [index("lines_document").on(t.documentId, t.position)],
);

export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    invoiceId: text("invoice_id").notNull(),
    amount: integer("amount").notNull(),
    date: text("date").notNull(),
    method: text("method").notNull(),
    memo: text("memo").notNull().default(""),
    createdBy: text("created_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("payments_invoice").on(t.invoiceId)],
);

/** Document number sequences per organization. */
export const counters = sqliteTable(
  "counters",
  {
    orgId: text("org_id").notNull(),
    name: text("name").notNull(),
    value: integer("value").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.name] })],
);
