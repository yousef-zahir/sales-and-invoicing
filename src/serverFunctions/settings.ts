import { createServerFn } from "@tanstack/react-start";
import * as company from "@/server/company";
import { listPeople } from "@/server/viewer";
import { viewerMiddleware } from "./viewer";

/** The settings page: admins only. */
export const getSettings = createServerFn()
  .middleware([viewerMiddleware])
  .handler(async ({ context: { viewer } }) => {
    // The page's 403 status is set in src/entry.worker.ts.
    if (!viewer.admin) return { admin: false as const };
    const [details, stages] = await Promise.all([
      company.getCompany(viewer.orgId),
      company.listStages(viewer),
    ]);
    return { admin: true as const, company: details, stages };
  });

/** What every page needs: who is looking, and the company's currency. */
export const getSession = createServerFn()
  .middleware([viewerMiddleware])
  .handler(async ({ context: { viewer } }) => {
    const details = await company.getCompany(viewer.orgId);
    return { id: viewer.id, email: viewer.email, admin: viewer.admin, currency: details.currency };
  });

export const getPeople = createServerFn()
  .middleware([viewerMiddleware])
  .handler(({ context: { viewer } }) => listPeople(viewer));

export const saveCompany = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => company.companyInput.parse(data))
  .handler(({ data, context: { viewer } }) => company.saveCompany(viewer, data));

export const saveStage = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => company.stageInput.parse(data))
  .handler(({ data, context: { viewer } }) => company.saveStage(viewer, data));

export const moveStage = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => company.moveStageInput.parse(data))
  .handler(({ data, context: { viewer } }) => company.moveStage(viewer, data));

export const deleteStage = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => company.stageIdInput.parse(data))
  .handler(({ data, context: { viewer } }) => company.deleteStage(viewer, data));
