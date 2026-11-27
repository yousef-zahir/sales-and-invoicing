import { createMiddleware } from "@tanstack/react-start";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { ensureViewer } from "@/server/viewer";

/** The member the Gateway signed in, with their row and organization set up. */
export const viewerMiddleware = createMiddleware({ type: "function" })
  .middleware([ensureUserMiddleware])
  .server(async ({ next, context }) =>
    next({ context: { viewer: await ensureViewer(context.user) } }),
  );
