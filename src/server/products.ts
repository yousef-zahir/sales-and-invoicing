import { and, asc, eq, isNotNull, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { products } from "@/db/schema";
import { toBasisPoints, toCents } from "./money";
import { UserError, requireAdmin, type Viewer } from "./viewer";

const shown = {
  id: products.id,
  name: products.name,
  description: products.description,
  unitPrice: products.unitPrice,
  taxBp: products.taxBp,
  archived: sql<boolean>`${products.archivedAt} is not null`,
};

export const listProductsInput = z
  .object({ q: z.string().trim().max(100).default(""), archived: z.boolean().default(false) })
  .strict();

export function listProducts(viewer: Viewer, input: z.infer<typeof listProductsInput>) {
  const term = `%${input.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  return db
    .select(shown)
    .from(products)
    .where(
      and(
        eq(products.orgId, viewer.orgId),
        input.archived ? isNotNull(products.archivedAt) : isNull(products.archivedAt),
        input.q
          ? or(
              sql`${products.name} like ${term} escape '\\'`,
              sql`${products.description} like ${term} escape '\\'`,
            )
          : undefined,
      ),
    )
    .orderBy(asc(sql`${products.name} collate nocase`));
}

export async function findActiveProduct(viewer: Viewer, id: string) {
  const [row] = await db
    .select(shown)
    .from(products)
    .where(and(eq(products.orgId, viewer.orgId), eq(products.id, id), isNull(products.archivedAt)));
  return row ?? null;
}

export const productInput = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(1, "Name the product.").max(120),
    description: z.string().trim().max(1000),
    unitPrice: z.number().min(0).max(100_000_000),
    taxPercent: z.number().min(0).max(100),
  })
  .strict();

export async function saveProduct(viewer: Viewer, { id, unitPrice, taxPercent, ...input }: z.infer<typeof productInput>) {
  requireAdmin(viewer);
  const values = { ...input, unitPrice: toCents(unitPrice), taxBp: toBasisPoints(taxPercent) };
  if (id) {
    const [row] = await db
      .update(products)
      .set(values)
      .where(and(eq(products.orgId, viewer.orgId), eq(products.id, id)))
      .returning({ id: products.id });
    if (!row) throw new UserError("That product no longer exists.");
    return row;
  }
  const [row] = await db
    .insert(products)
    .values({ ...values, id: crypto.randomUUID(), orgId: viewer.orgId })
    .returning({ id: products.id });
  return row!;
}

export const archiveProductInput = z.object({ id: z.string().uuid(), archived: z.boolean() }).strict();

export async function archiveProduct(viewer: Viewer, input: z.infer<typeof archiveProductInput>) {
  requireAdmin(viewer);
  await db
    .update(products)
    .set({ archivedAt: input.archived ? new Date().toISOString() : null })
    .where(and(eq(products.orgId, viewer.orgId), eq(products.id, input.id)));
}
