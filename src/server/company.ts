import { and, asc, count, eq, gt, lt, desc, max } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { company, opportunities, stages } from "@/db/schema";
import { UserError, requireAdmin, type Viewer } from "./viewer";

export interface Company {
  name: string;
  address: string;
  currency: string;
}

export async function getCompany(orgId: string): Promise<Company> {
  const [row] = await db
    .select({ name: company.name, address: company.address, currency: company.currency })
    .from(company)
    .where(eq(company.orgId, orgId));
  return row ?? { name: "", address: "", currency: "USD" };
}

export const companyInput = z
  .object({
    name: z.string().trim().max(120),
    address: z.string().trim().max(500),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Use a three-letter currency code, such as EUR.")
      .refine((code) => {
        try {
          new Intl.NumberFormat("en", { style: "currency", currency: code });
          return true;
        } catch {
          return false;
        }
      }, "Unknown currency code."),
  })
  .strict();

export async function saveCompany(
  viewer: Viewer,
  input: z.infer<typeof companyInput>,
): Promise<Company> {
  requireAdmin(viewer);
  await db
    .update(company)
    .set(input)
    .where(eq(company.orgId, viewer.orgId));
  return getCompany(viewer.orgId);
}

// Stages

export function listStages(viewer: Viewer) {
  return db
    .select({
      id: stages.id,
      name: stages.name,
      probability: stages.probability,
      sequence: stages.sequence,
    })
    .from(stages)
    .where(eq(stages.orgId, viewer.orgId))
    .orderBy(asc(stages.sequence), asc(stages.name));
}

export async function findStage(viewer: Viewer, id: string) {
  const [stage] = await db
    .select()
    .from(stages)
    .where(and(eq(stages.orgId, viewer.orgId), eq(stages.id, id)));
  return stage ?? null;
}

export const stageInput = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(1, "Name the stage.").max(60),
    probability: z.number().int().min(0).max(100),
  })
  .strict();

export async function saveStage(viewer: Viewer, input: z.infer<typeof stageInput>) {
  requireAdmin(viewer);
  if (input.id) {
    const [stage] = await db
      .update(stages)
      .set({ name: input.name, probability: input.probability })
      .where(and(eq(stages.orgId, viewer.orgId), eq(stages.id, input.id)))
      .returning({ id: stages.id });
    if (!stage) throw new UserError("That stage no longer exists.");
    return stage;
  }
  const [last] = await db
    .select({ sequence: max(stages.sequence) })
    .from(stages)
    .where(eq(stages.orgId, viewer.orgId));
  const [stage] = await db
    .insert(stages)
    .values({
      id: crypto.randomUUID(),
      orgId: viewer.orgId,
      name: input.name,
      probability: input.probability,
      sequence: (last?.sequence ?? -1) + 1,
    })
    .returning({ id: stages.id });
  return stage!;
}

export const moveStageInput = z
  .object({ id: z.string().uuid(), direction: z.enum(["up", "down"]) })
  .strict();

/** Swaps the stage with its neighbour. */
export async function moveStage(viewer: Viewer, input: z.infer<typeof moveStageInput>) {
  requireAdmin(viewer);
  const stage = await findStage(viewer, input.id);
  if (!stage) throw new UserError("That stage no longer exists.");
  const up = input.direction === "up";
  const [neighbour] = await db
    .select()
    .from(stages)
    .where(
      and(
        eq(stages.orgId, viewer.orgId),
        up ? lt(stages.sequence, stage.sequence) : gt(stages.sequence, stage.sequence),
      ),
    )
    .orderBy(up ? desc(stages.sequence) : asc(stages.sequence))
    .limit(1);
  if (!neighbour) return;
  await db.batch([
    db.update(stages).set({ sequence: neighbour.sequence }).where(eq(stages.id, stage.id)),
    db.update(stages).set({ sequence: stage.sequence }).where(eq(stages.id, neighbour.id)),
  ]);
}

export const stageIdInput = z.object({ id: z.string().uuid() }).strict();

export async function deleteStage(viewer: Viewer, { id }: { id: string }) {
  requireAdmin(viewer);
  const [used] = await db
    .select({ n: count() })
    .from(opportunities)
    .where(and(eq(opportunities.orgId, viewer.orgId), eq(opportunities.stageId, id)));
  if ((used?.n ?? 0) > 0)
    throw new UserError("Move this stage's opportunities to another stage first.");
  const all = await listStages(viewer);
  if (all.length <= 1) throw new UserError("The pipeline needs at least one stage.");
  await db.delete(stages).where(and(eq(stages.orgId, viewer.orgId), eq(stages.id, id)));
}
