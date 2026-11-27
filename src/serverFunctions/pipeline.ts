import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import * as activities from "@/server/activities";
import * as opportunities from "@/server/opportunities";
import { quotesOfOpportunity } from "@/server/quotes";
import { viewerMiddleware } from "./viewer";

export const getBoard = createServerFn()
  .middleware([viewerMiddleware])
  .validator((data: unknown) => opportunities.boardInput.parse(data ?? {}))
  .handler(({ data, context: { viewer } }) => opportunities.getBoard(viewer, data));

export const getOpportunity = createServerFn()
  .middleware([viewerMiddleware])
  .validator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context: { viewer } }) => {
    const opportunity = await opportunities.findOpportunity(viewer, data.id);
    if (!opportunity) throw notFound();
    const [acts, quotes] = await Promise.all([
      activities.activitiesOf(viewer, opportunity.id),
      quotesOfOpportunity(viewer, opportunity.id),
    ]);
    return { opportunity, activities: acts, quotes };
  });

export const saveOpportunity = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => opportunities.opportunityInput.parse(data))
  .handler(({ data, context: { viewer } }) => opportunities.saveOpportunity(viewer, data));

export const moveOpportunity = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => opportunities.moveInput.parse(data))
  .handler(({ data, context: { viewer } }) => opportunities.moveOpportunity(viewer, data));

export const setOpportunityStatus = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => opportunities.closeInput.parse(data))
  .handler(({ data, context: { viewer } }) => opportunities.setOpportunityStatus(viewer, data));

export const openOpportunitiesOf = createServerFn()
  .middleware([viewerMiddleware])
  .validator((data: unknown) => z.object({ contactId: z.string().uuid() }).parse(data))
  .handler(({ data, context: { viewer } }) => opportunities.openOpportunitiesOf(viewer, data.contactId));

export const myActivities = createServerFn()
  .middleware([viewerMiddleware])
  .handler(({ context: { viewer } }) => activities.myActivities(viewer));

export const scheduleActivity = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => activities.scheduleInput.parse(data))
  .handler(({ data, context: { viewer } }) => activities.scheduleActivity(viewer, data));

export const closeActivity = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => activities.closeActivityInput.parse(data))
  .handler(({ data, context: { viewer } }) => activities.closeActivity(viewer, data));
