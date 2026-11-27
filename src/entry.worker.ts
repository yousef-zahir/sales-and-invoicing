import tanstackEntry from "@tanstack/react-start/server-entry";
import { everyApp, getEveryAppUser, isAdmin } from "@every-app/sdk/server";

/** Pages only admins may open; anyone else gets the page's refusal with a 403. */
const ADMIN_PAGES = new Set(["/settings"]);

// everyApp() verifies the identity the Gateway sent before any request reaches
// the app (a request from anywhere else is a 401).
export default everyApp<Env>(async (request, env) => {
  const response = await tanstackEntry.fetch(request);
  if (request.method === "GET" && ADMIN_PAGES.has(new URL(request.url).pathname) && response.status === 200) {
    const user = await getEveryAppUser(request, env);
    if (!user || !isAdmin(user))
      return new Response(response.body, { status: 403, headers: response.headers });
  }
  return response;
});
