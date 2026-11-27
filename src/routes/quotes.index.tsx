import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { AppShell } from "@/client/components/AppShell";
import { EmptyState } from "@/client/components/EmptyState";
import { FormDialog, FormRow } from "@/client/components/FormDialog";
import { PageHeader } from "@/client/components/PageHeader";
import { Picker } from "@/client/components/Picker";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { StatusBadge } from "@/client/components/StatusBadge";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { formatDate, formatMoney } from "@/client/lib/format";
import { pickableContacts } from "@/serverFunctions/contacts";
import { createQuote, listQuotes } from "@/serverFunctions/documents";
import { openOpportunitiesOf } from "@/serverFunctions/pipeline";
import { getSession } from "@/serverFunctions/settings";

const STATES = ["all", "draft", "sent", "accepted", "declined", "confirmed", "cancelled"] as const;
const search = z.object({ state: z.enum(STATES).optional().catch(undefined) });

export const Route = createFileRoute("/quotes/")({
  validateSearch: search,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [session, quotes] = await Promise.all([getSession(), listQuotes({ data: { state: deps.state ?? "all" } })]);
    return { session, quotes };
  },
  head: () => ({ meta: [{ title: "Quotations" }] }),
  component: QuotesPage,
});

function QuotesPage() {
  const { session, quotes } = Route.useLoaderData();
  const s = Route.useSearch();
  const navigate = useNavigate({ from: "/quotes/" });
  const [creating, setCreating] = useState(false);
  return (
    <AppShell>
      <PageHeader title="Quotations" actions={<Button onClick={() => setCreating(true)}>New quotation</Button>} />
      <SegmentedToggle
        showLabels
        items={[
          { value: "all", label: "All", icon: null },
          { value: "draft", label: "Draft", icon: null },
          { value: "sent", label: "Sent", icon: null },
          { value: "accepted", label: "Accepted", icon: null },
          { value: "declined", label: "Declined", icon: null },
          { value: "confirmed", label: "Orders", icon: null },
          { value: "cancelled", label: "Cancelled", icon: null },
        ]}
        value={s.state ?? "all"}
        onChange={(v) => navigate({ search: { state: v === "all" ? undefined : v } })}
      />
      {quotes.length === 0 ? (
        s.state ? <EmptyState kind="filtered" title="No quotations in this state" /> : <EmptyState title="No quotations yet" />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Number</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Valid until</TableHead>
                {session.admin ? <TableHead>Salesperson</TableHead> : null}
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {quotes.map((q) => (
                <TableRow key={q.id} data-testid="quote-row">
                  <TableCell>
                    <Link to="/quotes/$id" params={{ id: q.id }} className="font-medium hover:underline">{q.number}</Link>
                  </TableCell>
                  <TableCell>{q.contactName}</TableCell>
                  <TableCell>{formatDate(q.validUntil)}</TableCell>
                  {session.admin ? <TableCell className="text-muted-foreground">{q.ownerEmail}</TableCell> : null}
                  <TableCell className="text-right tabular-nums">{formatMoney(q.total, session.currency)}</TableCell>
                  <TableCell><StatusBadge status={q.state} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <NewQuoteDialog open={creating} onOpenChange={setCreating} />
    </AppShell>
  );
}

function NewQuoteDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const [contacts, setContacts] = useState<{ value: string; label: string }[]>([]);
  const [opportunities, setOpportunities] = useState<{ value: string; label: string }[]>([]);
  const [contactId, setContactId] = useState<string | null>(null);
  const [opportunityId, setOpportunityId] = useState("");
  const [validUntil, setValidUntil] = useState("");
  useEffect(() => {
    if (open) void pickableContacts({ data: {} }).then((rows) => setContacts(rows.map((c) => ({ value: c.id, label: c.name }))));
  }, [open]);
  useEffect(() => {
    setOpportunityId("");
    if (!contactId) return setOpportunities([]);
    void openOpportunitiesOf({ data: { contactId } }).then((rows) =>
      setOpportunities(rows.map((o) => ({ value: o.id, label: o.title }))),
    );
  }, [contactId]);
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="New quotation"
      submitLabel="Create"
      onSubmit={async () => {
        if (!contactId) throw new Error("Pick a customer.");
        const { id } = await createQuote({
          data: { contactId, opportunityId: opportunityId || null, validUntil: validUntil || undefined },
        });
        await navigate({ to: "/quotes/$id", params: { id } });
      }}
    >
      <FormRow label="Customer" htmlFor="quote-contact">
        <Picker id="quote-contact" testId="quote-contact-select" value={contactId} onChange={setContactId} options={contacts} placeholder={contacts.length ? "Choose a customer" : "Add a contact first"} />
      </FormRow>
      {opportunities.length > 0 ? (
        <FormRow label="Opportunity" htmlFor="quote-opportunity">
          <Picker id="quote-opportunity" testId="quote-opportunity-select" value={opportunityId} onChange={setOpportunityId} options={[{ value: "", label: "None" }, ...opportunities]} />
        </FormRow>
      ) : null}
      <FormRow label="Valid until" htmlFor="quote-valid-until">
        <Input id="quote-valid-until" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
      </FormRow>
    </FormDialog>
  );
}
