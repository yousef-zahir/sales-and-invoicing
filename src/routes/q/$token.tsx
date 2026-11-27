import { createFileRoute } from "@tanstack/react-router";
import { PublicDocument } from "@/client/components/PublicDocument";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { formatDate } from "@/client/lib/format";
import { getPublicQuote } from "@/serverFunctions/public";

// The customer's view of a sent quotation. Public: the link's token is the
// key (everyapp.config.ts), and the page shows only customer-facing fields.
export const Route = createFileRoute("/q/$token")({
  loader: ({ params }) => getPublicQuote({ data: { token: params.token } }),
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData ? `Quotation ${loaderData.number}` : "Quotation" }, { name: "robots", content: "noindex" }],
  }),
  component: PublicQuote,
});

function PublicQuote() {
  const quote = Route.useLoaderData();
  const { token } = Route.useParams();
  const open = quote.state === "sent" && !quote.expired;
  return (
    <PublicDocument
      company={quote.company}
      customer={quote.customer}
      title={`Quotation ${quote.number}`}
      meta={`Valid until ${formatDate(quote.validUntil)}`}
      lines={quote.lines}
      totals={quote}
    >
      {open ? (
        <section className="space-y-4 rounded-xl border border-border bg-card p-4">
          <form method="post" action={`/q/${token}/respond`} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="action" value="accept" />
            <div className="grid flex-1 gap-1.5">
              <label htmlFor="signer" className="text-sm font-medium">Your name</label>
              <Input id="signer" name="name" required maxLength={120} autoComplete="name" />
            </div>
            <Button type="submit">Accept</Button>
          </form>
          <form method="post" action={`/q/${token}/respond`}>
            <input type="hidden" name="action" value="decline" />
            <Button type="submit" variant="outline">Decline</Button>
          </form>
        </section>
      ) : (
        <Alert data-testid="quote-response">
          <AlertDescription>
            {quote.state === "accepted"
              ? `Accepted by ${quote.signedName} on ${formatDate(quote.respondedAt)}.`
              : quote.state === "declined"
                ? `Declined on ${formatDate(quote.respondedAt)}.`
                : quote.state === "confirmed"
                  ? "This quotation is confirmed."
                  : quote.state === "cancelled"
                    ? "This quotation was withdrawn."
                    : `This quotation expired on ${formatDate(quote.validUntil)}.`}
          </AlertDescription>
        </Alert>
      )}
    </PublicDocument>
  );
}
