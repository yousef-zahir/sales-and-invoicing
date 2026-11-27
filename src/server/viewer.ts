import { isAdmin, type EveryAppUser } from "@every-app/sdk/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { company, stages, users } from "@/db/schema";

/** The signed-in member as every query sees them. */
export interface Viewer {
  id: string;
  orgId: string;
  email: string;
  admin: boolean;
}

export class UserError extends Error {}

const DEFAULT_STAGES: [string, number][] = [
  ["New", 10],
  ["Qualified", 30],
  ["Proposal", 60],
  ["Negotiation", 80],
];

/**
 * The member's own row, made on first sight with the email the Gateway gave.
 * The first member of an organization also creates its company row and
 * pipeline stages.
 */
export async function ensureViewer(user: EveryAppUser): Promise<Viewer> {
  const [, created] = await db.batch([
    db
      .insert(users)
      .values({ id: user.id, orgId: user.orgId, email: user.email })
      .onConflictDoUpdate({ target: users.id, set: { email: user.email } }),
    db
      .insert(company)
      .values({ orgId: user.orgId, name: user.orgName ?? "" })
      .onConflictDoNothing()
      .returning({ orgId: company.orgId }),
  ]);
  if (created.length > 0) {
    await db.insert(stages).values(
      DEFAULT_STAGES.map(([name, probability], sequence) => ({
        id: crypto.randomUUID(),
        orgId: user.orgId,
        name,
        sequence,
        probability,
      })),
    );
  }
  return {
    id: user.id,
    orgId: user.orgId,
    email: user.email,
    admin: isAdmin(user),
  };
}

export function requireAdmin(viewer: Viewer): void {
  if (!viewer.admin) throw new UserError("Only admins can do that.");
}

/** The organization's members the app has seen, for owner and assignee pickers. */
export function listPeople(viewer: Viewer) {
  return db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.orgId, viewer.orgId))
    .orderBy(users.email);
}

export async function isPerson(viewer: Viewer, id: string): Promise<boolean> {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.orgId, viewer.orgId), eq(users.id, id)));
  return Boolean(row);
}
