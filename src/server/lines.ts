import { and, asc, eq, max, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { invoices, lines, quotes } from "@/db/schema";
import { lineAmounts, toBasisPoints, toCents } from "./money";
import { findActiveProduct } from "./products";
import { UserError, type Viewer } from "./viewer";

export type DocumentType = "quote" | "invoice";

export function linesOf(orgId: string, documentId: string) {
  return db
    .select({
      id: lines.id,
      productId: lines.productId,
      description: lines.description,
      quantity: lines.quantity,
      unitPrice: lines.unitPrice,
      discountBp: lines.discountBp,
      taxBp: lines.taxBp,
      subtotal: lines.subtotal,
      tax: lines.tax,
    })
    .from(lines)
    .where(and(eq(lines.orgId, orgId), eq(lines.documentId, documentId)))
    .orderBy(asc(lines.position));
}

/** The statement that recomputes a document's totals from its lines. */
export function recomputeTotals(type: DocumentType, documentId: string) {
  const table = type === "quote" ? quotes : invoices;
  const untaxed = sql`(select coalesce(sum(${lines.subtotal}), 0) from ${lines} where ${lines.documentId} = ${documentId})`;
  const tax = sql`(select coalesce(sum(${lines.tax}), 0) from ${lines} where ${lines.documentId} = ${documentId})`;
  return db
    .update(table)
    .set({ untaxed, tax, total: sql`${untaxed} + ${tax}` })
    .where(eq(table.id, documentId));
}

export const lineInput = z
  .object({
    documentId: z.string().uuid(),
    lineId: z.string().uuid().optional(),
    productId: z.string().uuid().optional(),
    description: z.string().trim().max(500).optional(),
    quantity: z.number().positive("Quantity must be more than zero.").max(1_000_000),
    unitPrice: z.number().min(0).max(100_000_000).optional(),
    discountPercent: z.number().min(0).max(100).optional(),
    taxPercent: z.number().min(0).max(100).optional(),
  })
  .strict();

/**
 * Adds or changes a line of a draft. A catalog line copies the product's
 * name, price and tax now, so later catalog edits leave it alone.
 */
export async function saveLine(
  viewer: Viewer,
  type: DocumentType,
  input: z.infer<typeof lineInput>,
) {
  let values: {
    productId: string | null;
    description: string;
    unitPrice: number;
    discountBp: number;
    taxBp: number;
  };
  if (input.productId && !input.lineId) {
    const product = await findActiveProduct(viewer, input.productId);
    if (!product) throw new UserError("Pick a product from the catalog.");
    values = {
      productId: product.id,
      description: product.name,
      unitPrice: product.unitPrice,
      discountBp: toBasisPoints(input.discountPercent ?? 0),
      taxBp: product.taxBp,
    };
  } else {
    if (!input.description) throw new UserError("Write a description.");
    values = {
      productId: null,
      description: input.description,
      unitPrice: toCents(input.unitPrice ?? 0),
      discountBp: toBasisPoints(input.discountPercent ?? 0),
      taxBp: toBasisPoints(input.taxPercent ?? 0),
    };
  }
  const amounts = lineAmounts({ ...values, quantity: input.quantity });
  if (input.lineId) {
    const { productId: _keep, ...changed } = values;
    await db.batch([
      db
        .update(lines)
        .set({ ...changed, quantity: input.quantity, ...amounts })
        .where(and(eq(lines.orgId, viewer.orgId), eq(lines.id, input.lineId), eq(lines.documentId, input.documentId))),
      recomputeTotals(type, input.documentId),
    ]);
    return;
  }
  const [last] = await db
    .select({ position: max(lines.position) })
    .from(lines)
    .where(eq(lines.documentId, input.documentId));
  await db.batch([
    db.insert(lines).values({
      ...values,
      ...amounts,
      id: crypto.randomUUID(),
      orgId: viewer.orgId,
      documentType: type,
      documentId: input.documentId,
      position: (last?.position ?? -1) + 1,
      quantity: input.quantity,
    }),
    recomputeTotals(type, input.documentId),
  ]);
}

export const removeLineInput = z
  .object({ documentId: z.string().uuid(), lineId: z.string().uuid() })
  .strict();

export async function removeLine(viewer: Viewer, type: DocumentType, input: z.infer<typeof removeLineInput>) {
  await db.batch([
    db
      .delete(lines)
      .where(and(eq(lines.orgId, viewer.orgId), eq(lines.id, input.lineId), eq(lines.documentId, input.documentId))),
    recomputeTotals(type, input.documentId),
  ]);
}

/** Copies lines from one document to a new one, amounts and all. */
export async function copyLinesStatements(orgId: string, fromId: string, toType: DocumentType, toId: string) {
  const source = await linesOf(orgId, fromId);
  return source.map((line, position) =>
    db.insert(lines).values({
      ...line,
      id: crypto.randomUUID(),
      orgId,
      documentType: toType,
      documentId: toId,
      position,
    }),
  );
}
