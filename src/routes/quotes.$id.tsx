import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AppShell } from "@/client/components/AppShell";
import { BackLink } from "@/client/components/BackLink";
import { ConfirmButton } from "@/client/components/ConfirmButton";
import { CopyButton } from "@/client/components/CopyButton";
import { DocumentLines, type LineChange } from "@/client/components/DocumentLines";
import { PageHeader } from "@/client/components/PageHeader";
import { Details, Section } from "@/client/components/Section";
import { StatusBadge } from "@/client/components/StatusBadge";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { errorMessage, formatDate, todayIso } from "@/client/lib/format";
import {
  emailQuote,
  getQuote,
  invoiceFromQuote,
  quoteAction,
  removeQuoteLine,
  saveQuoteDetails,
  saveQuoteLine,
} from "@/serverFunctions/documents";
import { listProducts } from "@/serverFunctions/products";
import { getSession } from "@/serverFunctions/settings";

export const Route = createFileRoute("/quotes/$id")({
  loader: async ({ params }) => {
    const [session, quote, products] = await Promise.all([
      getSession(),
      getQuote({ data: { id: params.id } }),
      listProducts({ data: {} }),
    ]);
    return { session, quote, products };
  },
  head: ({ loaderData }) => ({ meta: loaderData ? [{ title: loaderData.quote.number }] : [] }),
  component: QuotePage,
});

function QuotePage() {
  const { session, quote, products } = Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();
  const [validUntil, setValidUntil] = useState(quote.validUntil);
  const draft = quote.state === "draft";
  const expired = quote.validUntil < todayIso();

  async function act(work: () => Promise<unknown>) {
    try {
      await work();
      await router.invalidate();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  const action = (name: "send" | "confirm" | "cancel" | "reset") => act(() => quoteAction({ data: { id: quote.id, action: name } }));

  return (
    <AppShell>
      <PageHeader
        backLink={<BackLink to="/quotes">Quotations</BackLink>}
        title={quote.number}
        description={<StatusBadge status={quote.state} testId="quote-status" />}
        actions={
          <>
            {draft ? <Button onClick={() => action("send")}>Mark as sent</Button> : null}
            {["draft", "sent", "accepted"].includes(quote.state) ? (
              <Button variant={draft ? "outline" : "default"} onClick={() => action("confirm")}>Confirm order</Button>
            ) : null}
            {quote.state === "confirmed" ? (
              <Button
                onClick={() =>
                  act(async () => {
                    const { id } = await invoiceFromQuote({ data: { quoteId: quote.id } });
                    await navigate({ to: "/invoices/$id", params: { id } });
                  })
                }
              >
                Create invoice
              </Button>
            ) : null}
            {["cancelled", "declined"].includes(quote.state) ? (
              <Button variant="outline" onClick={() => action("reset")}>Back to draft</Button>
            ) : null}
            {quote.state !== "cancelled" ? (
              <ConfirmButton
                label="Cancel quotation"
                title={`Cancel ${quote.number}?`}
                description={quote.state === "sent" ? "The customer can no longer accept it." : undefined}
                destructive
                onConfirm={async () => {
                  await quoteAction({ data: { id: quote.id, action: "cancel" } });
                  await router.invalidate();
                }}
              />
            ) : null}
          </>
        }
      />

      {quote.link ? (
        <Section title="Customer link">
          <div className="flex flex-wrap items-center gap-2">
            <Input readOnly value={quote.link} data-testid="customer-link" aria-label="Customer link" className="max-w-xl flex-1 bg-card" />
            <CopyButton value={quote.link} successMessage="Link copied" label="Copy link" size="default" />
            {quote.canEmail ? (
              <Button
                variant="outline"
                onClick={() =>
                  act(async () => {
                    const { to } = await emailQuote({ data: { id: quote.id } });
                    toast.success(`Sent to ${to}`);
                  })
                }
              >
                Email link
              </Button>
            ) : null}
          </div>
        </Section>
      ) : null}

      {quote.state === "accepted" || quote.state === "declined" ? (
        <Alert data-testid="customer-response">
          <AlertDescription>
            {quote.state === "accepted"
              ? `Accepted by ${quote.signedName} on ${formatDate(quote.respondedAt)}.`
              : `Declined by the customer on ${formatDate(quote.respondedAt)}.`}
          </AlertDescription>
        </Alert>
      ) : null}

      <Details
        items={[
          ["Customer", <Link key="c" to="/contacts/$id" params={{ id: quote.contactId }} className="text-primary hover:underline">{quote.contactName}</Link>],
          ["Opportunity", quote.opportunityId ? <Link key="o" to="/opportunities/$id" params={{ id: quote.opportunityId }} className="text-primary hover:underline">{quote.opportunityTitle}</Link> : ""],
          ["Valid until", `${formatDate(quote.validUntil)}${expired && ["draft", "sent"].includes(quote.state) ? " (expired)" : ""}`],
          ["Salesperson", quote.ownerEmail],
          ...(quote.invoices.length
            ? ([["Invoices", <span key="i" className="flex flex-wrap gap-2">{quote.invoices.map((i) => <Link key={i.id} to="/invoices/$id" params={{ id: i.id }} className="text-primary hover:underline">{i.number ?? "Draft invoice"}</Link>)}</span>]] as [string, ReactNode][])
            : []),
        ]}
      />

      {draft ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void act(() => saveQuoteDetails({ data: { id: quote.id, validUntil } }));
          }}
        >
          <div className="grid gap-1.5">
            <label htmlFor="valid-until" className="text-sm font-medium">Valid until</label>
            <Input id="valid-until" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="bg-card" />
          </div>
          <Button type="submit" variant="outline">Save date</Button>
        </form>
      ) : null}

      <Section title="Lines">
        <DocumentLines
          lines={quote.lines}
          currency={session.currency}
          totals={quote}
          editable={draft}
          products={products}
          onSave={async (change: LineChange) => {
            await saveQuoteLine({ data: { documentId: quote.id, ...change } });
            await router.invalidate();
          }}
          onRemove={(lineId) => act(() => removeQuoteLine({ data: { documentId: quote.id, lineId } }))}
        />
      </Section>
    </AppShell>
  );
}
