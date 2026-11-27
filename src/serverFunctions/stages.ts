import { createServerFn } from "@tanstack/react-start";
import { listStages } from "@/server/company";
import { viewerMiddleware } from "./viewer";

/** The pipeline's stages, in order: every member reads them. */
export const listStagesFn = createServerFn()
  .middleware([viewerMiddleware])
  .handler(({ context: { viewer } }) => listStages(viewer));
