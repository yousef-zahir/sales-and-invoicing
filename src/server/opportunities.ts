import { and, asc, desc, eq, exists, ne, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activities, contacts, opportunities, stages, users } from "@/db/schema";
import { findStage, listStages } from "./company";
import { requireActiveContact } from "./contacts";
import { toCents } from "./money";
import { UserError, isPerson, type Viewer } from "./viewer";

/**
 * Who sees an opportunity: admins all of them, everyone else the ones they
 * own or have an activity on.
 */
export function visibleOpportunity(viewer: Viewer): SQL | undefined {
  const org = eq(opportunities.orgId, viewer.orgId);
  if (viewer.admin) return org;
  return and(
    org,
    or(
      eq(opportunities.ownerId, viewer.id),
      exists(
        db
          .select({ one: sql`1` })
          .from(activities)
          .where(
            and(
              eq(activities.opportunityId, opportunities.id),
              eq(activities.assigneeId, viewer.id),
            ),
          ),
      ),
    ),
  );
}

const shown = {
  id: opportunities.id,
  title: opportunities.title,
  contactId: opportunities.contactId,
  contactName: contacts.name,
  ownerId: opportunities.ownerId,
  ownerEmail: users.email,
  stageId: opportunities.stageId,
  stageName: stages.name,
  expectedRevenue: opportunities.expectedRevenue,
  probability: opportunities.probability,
  expectedClose: opportunities.expectedClose,
  priority: opportunities.priority,
  status: opportunities.status,
  lostReason: opportunities.lostReason,
  closedAt: opportunities.closedAt,
};

function selectOpportunities() {
  return db
    .select(shown)
    .from(opportunities)
    .innerJoin(contacts, eq(contacts.id, opportunities.contactId))
    .leftJoin(users, eq(users.id, opportunities.ownerId))
    .leftJoin(stages, eq(stages.id, opportunities.stageId));
}

export const boardInput = z
  .object({
    mine: z.boolean().default(false),
    status: z.enum(["open", "won", "lost"]).default("open"),
  })
  .strict();

export async function getBoard(viewer: Viewer, input: z.infer<typeof boardInput>) {
  const [stageRows, rows] = await Promise.all([
    listStages(viewer),
    selectOpportunities()
      .where(
        and(
          visibleOpportunity(viewer),
          eq(opportunities.status, input.status),
          input.mine ? eq(opportunities.ownerId, viewer.id) : undefined,
        ),
      )
      .orderBy(desc(opportunities.priority), desc(opportunities.createdAt)),
  ]);
  return { stages: stageRows, opportunities: rows };
}

export async function findOpportunity(viewer: Viewer, id: string) {
  const [row] = await selectOpportunities().where(
    and(visibleOpportunity(viewer), eq(opportunities.id, id)),
  );
  return row ?? null;
}

export function opportunitiesOfContact(viewer: Viewer, contactId: string) {
  return selectOpportunities()
    .where(and(visibleOpportunity(viewer), eq(opportunities.contactId, contactId)))
    .orderBy(desc(opportunities.createdAt));
}

export const opportunityInput = z
  .object({
    id: z.string().uuid().optional(),
    title: z.string().trim().min(1, "Give a title.").max(160),
    contactId: z.string().uuid("Pick a customer."),
    stageId: z.string().uuid().optional(),
    ownerId: z.string().min(1).optional(),
    expectedRevenue: z.number().min(0).max(1_000_000_000),
    probability: z.number().int().min(0).max(100).optional(),
    expectedClose: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    priority: z.number().int().min(0).max(3),
  })
  .strict();

export async function saveOpportunity(viewer: Viewer, { id, ...input }: z.infer<typeof opportunityInput>) {
  const existing = id ? await findOpportunity(viewer, id) : null;
  if (id && !existing) throw new UserError("That opportunity no longer exists.");
  if (!existing || existing.contactId !== input.contactId)
    await requireActiveContact(viewer, input.contactId);
  let ownerId = existing?.ownerId ?? viewer.id;
  if (input.ownerId && input.ownerId !== ownerId) {
    if (!viewer.admin) throw new UserError("Only admins can change the salesperson.");
    if (!(await isPerson(viewer, input.ownerId))) throw new UserError("Pick a salesperson.");
    ownerId = input.ownerId;
  }
  const stageId = input.stageId ?? existing?.stageId ?? (await listStages(viewer))[0]?.id;
  const stage = stageId ? await findStage(viewer, stageId) : null;
  if (!stage) throw new UserError("Pick a stage.");
  const values = {
    title: input.title,
    contactId: input.contactId,
    ownerId,
    stageId: stage.id,
    expectedRevenue: toCents(input.expectedRevenue),
    probability: input.probability ?? (existing?.stageId === stage.id ? existing.probability : stage.probability),
    expectedClose: input.expectedClose,
    priority: input.priority,
  };
  if (existing) {
    await db.update(opportunities).set(values).where(and(eq(opportunities.orgId, viewer.orgId), eq(opportunities.id, existing.id)));
    return { id: existing.id };
  }
  const [row] = await db
    .insert(opportunities)
    .values({ ...values, id: crypto.randomUUID(), orgId: viewer.orgId })
    .returning({ id: opportunities.id });
  return row!;
}

export const moveInput = z.object({ id: z.string().uuid(), stageId: z.string().uuid() }).strict();

/** Moves an open opportunity to a stage and takes that stage's probability. */
export async function moveOpportunity(viewer: Viewer, input: z.infer<typeof moveInput>) {
  const opportunity = await findOpportunity(viewer, input.id);
  if (!opportunity) throw new UserError("That opportunity no longer exists.");
  const stage = await findStage(viewer, input.stageId);
  if (!stage) throw new UserError("That stage no longer exists.");
  await db
    .update(opportunities)
    .set({ stageId: stage.id, probability: stage.probability })
    .where(and(eq(opportunities.orgId, viewer.orgId), eq(opportunities.id, opportunity.id)));
}

export const closeInput = z
  .object({
    id: z.string().uuid(),
    status: z.enum(["won", "lost", "open"]),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export async function setOpportunityStatus(viewer: Viewer, input: z.infer<typeof closeInput>) {
  const opportunity = await findOpportunity(viewer, input.id);
  if (!opportunity) throw new UserError("That opportunity no longer exists.");
  if (input.status === "lost" && !input.reason) throw new UserError("Give a reason.");
  const stage = await findStage(viewer, opportunity.stageId);
  const change =
    input.status === "won"
      ? { status: "won", probability: 100, lostReason: null, closedAt: new Date().toISOString() }
      : input.status === "lost"
        ? { status: "lost", probability: 0, lostReason: input.reason!, closedAt: new Date().toISOString() }
        : { status: "open", probability: stage?.probability ?? opportunity.probability, lostReason: null, closedAt: null };
  await db
    .update(opportunities)
    .set(change)
    .where(and(eq(opportunities.orgId, viewer.orgId), eq(opportunities.id, opportunity.id), ne(opportunities.status, input.status)));
}

/** Open opportunities of a customer, for a new quotation. */
export function openOpportunitiesOf(viewer: Viewer, contactId: string) {
  return db
    .select({ id: opportunities.id, title: opportunities.title })
    .from(opportunities)
    .where(and(visibleOpportunity(viewer), eq(opportunities.contactId, contactId), eq(opportunities.status, "open")))
    .orderBy(asc(opportunities.title));
}
