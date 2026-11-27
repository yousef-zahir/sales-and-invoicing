import { createFileRoute } from "@tanstack/react-router";
import { respondInput, respondToQuote } from "@/server/quotes";

// The customer's answer to a quotation, posted by the form on /q/$token.
// Public: the token is the only key, and only a sent, still-valid quotation
// takes an answer.
export const Route = createFileRoute("/q/$token_/respond")({
  server: {
    handlers: {
      POST: async ({ request, params }: { request: Request; params: { token: string } }) => {
        const form = await request.formData().catch(() => null);
        const parsed = respondInput.safeParse({
          action: form?.get("action"),
          ...(form?.get("action") === "accept" ? { name: form?.get("name") } : {}),
        });
        if (!parsed.success) return new Response("Type your name to accept.", { status: 400 });
        const answered = await respondToQuote(params.token, parsed.data);
        if (answered === null) return new Response("Not found", { status: 404 });
        if (!answered)
          return new Response("This quotation can no longer be answered.", { status: 409 });
        const back = new URL(`/q/${encodeURIComponent(params.token)}`, request.url);
        return new Response(null, { status: 303, headers: { location: back.pathname } });
      },
    },
  },
});
