import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activities, opportunities, users } from "@/db/schema";
import { todayIso } from "./money";
import { findOpportunity, visibleOpportunity } from "./opportunities";
import { UserError, isPerson, type Viewer } from "./viewer";

export type ActivityTiming = "overdue" | "today" | "planned";

export function timing(dueDate: string, today = todayIso()): ActivityTiming {
  return dueDate < today ? "overdue" : dueDate === today ? "today" : "planned";
}

const shown = {
  id: activities.id,
  type: activities.type,
  summary: activities.summary,
  dueDate: activities.dueDate,
  state: activities.state,
  note: activities.note,
  closedAt: activities.closedAt,
  assigneeId: activities.assigneeId,
  assigneeEmail: users.email,
};

export async function activitiesOf(viewer: Viewer, opportunityId: string) {
  const today = todayIso();
  const rows = await db
    .select(shown)
    .from(activities)
    .leftJoin(users, eq(users.id, activities.assigneeId))
    .where(and(eq(activities.orgId, viewer.orgId), eq(activities.opportunityId, opportunityId)))
    .orderBy(asc(activities.dueDate), asc(activities.createdAt));
  return {
    open: rows.filter((a) => a.state === "open").map((a) => ({ ...a, timing: timing(a.dueDate, today) })),
    history: rows
      .filter((a) => a.state !== "open")
      .sort((a, b) => (b.closedAt ?? "").localeCompare(a.closedAt ?? "")),
  };
}

export async function myActivities(viewer: Viewer) {
  const today = todayIso();
  const rows = await db
    .select({ ...shown, opportunityId: opportunities.id, opportunityTitle: opportunities.title })
    .from(activities)
    .innerJoin(opportunities, eq(opportunities.id, activities.opportunityId))
    .leftJoin(users, eq(users.id, activities.assigneeId))
    .where(
      and(
        eq(activities.orgId, viewer.orgId),
        eq(activities.assigneeId, viewer.id),
        eq(activities.state, "open"),
      ),
    )
    .orderBy(asc(activities.dueDate), asc(activities.createdAt));
  return rows.map((a) => ({ ...a, timing: timing(a.dueDate, today) }));
}

export const scheduleInput = z
  .object({
    opportunityId: z.string().uuid(),
    type: z.enum(["call", "meeting", "email", "todo"]),
    summary: z.string().trim().min(1, "Write a summary.").max(200),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a due date."),
    assigneeId: z.string().min(1),
  })
  .strict();

export async function scheduleActivity(viewer: Viewer, input: z.infer<typeof scheduleInput>) {
  const opportunity = await findOpportunity(viewer, input.opportunityId);
  if (!opportunity) throw new UserError("That opportunity no longer exists.");
  if (!(await isPerson(viewer, input.assigneeId))) throw new UserError("Pick someone to assign it to.");
  const [row] = await db
    .insert(activities)
    .values({ ...input, id: crypto.randomUUID(), orgId: viewer.orgId, createdBy: viewer.id })
    .returning({ id: activities.id });
  return row!;
}

export const closeActivityInput = z
  .object({
    id: z.string().uuid(),
    state: z.enum(["done", "cancelled"]),
    note: z.string().trim().max(2000).optional(),
  })
  .strict();

/** Done (with an optional note) or cancelled, by its assignee or anyone who sees the opportunity. */
export async function closeActivity(viewer: Viewer, input: z.infer<typeof closeActivityInput>) {
  const [activity] = await db
    .select({ id: activities.id, assigneeId: activities.assigneeId, opportunityId: activities.opportunityId })
    .from(activities)
    .innerJoin(opportunities, eq(opportunities.id, activities.opportunityId))
    .where(and(eq(activities.id, input.id), visibleOpportunity(viewer)));
  if (!activity) throw new UserError("That activity no longer exists.");
  await db
    .update(activities)
    .set({
      state: input.state,
      note: input.state === "done" ? input.note || null : null,
      closedAt: new Date().toISOString(),
    })
    .where(and(eq(activities.id, activity.id), eq(activities.state, "open")));
  return { opportunityId: activity.opportunityId };
}

