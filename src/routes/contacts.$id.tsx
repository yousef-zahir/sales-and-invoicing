import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AppShell } from "@/client/components/AppShell";
import { BackLink } from "@/client/components/BackLink";
import { ConfirmButton } from "@/client/components/ConfirmButton";
import { ContactDialog } from "@/client/components/ContactDialog";
import { PageHeader } from "@/client/components/PageHeader";
import { Details, Section } from "@/client/components/Section";
import { StatusBadge } from "@/client/components/StatusBadge";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { errorMessage, formatDate, formatMoney } from "@/client/lib/format";
import { archiveContact, deleteContact, getContact } from "@/serverFunctions/contacts";
import { getSession } from "@/serverFunctions/settings";

export const Route = createFileRoute("/contacts/$id")({
  loader: async ({ params }) => {
    const [session, data] = await Promise.all([getSession(), getContact({ data: { id: params.id } })]);
    return { session, ...data };
  },
  head: ({ loaderData }) => ({ meta: loaderData ? [{ title: loaderData.contact.name }] : [] }),
  component: ContactPage,
});

function ContactPage() {
  const { session, contact, opportunities, quotes, invoices, people } = Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const money = (cents: number) => formatMoney(cents, session.currency);
  const archived = Boolean(contact.archivedAt);

  return (
    <AppShell>
      <PageHeader
        backLink={<BackLink to="/contacts">Contacts</BackLink>}
        title={contact.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{contact.isCompany ? "Company" : contact.companyName ? `Person at ${contact.companyName}` : "Person"}</span>
            {archived ? <Badge variant="secondary" data-testid="contact-archived">Archived</Badge> : null}
          </span>
        }
        actions={
          <>
            <Button variant="outline" onClick={() => setEditing(true)}>Edit</Button>
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await archiveContact({ data: { id: contact.id, archived: !archived } });
                  await router.invalidate();
                } catch (error) {
                  toast.error(errorMessage(error));
                }
              }}
            >
              {archived ? "Restore" : "Archive"}
            </Button>
            <ConfirmButton
              label="Delete"
              title={`Delete ${contact.name}?`}
              destructive
              onConfirm={async () => {
                await deleteContact({ data: { id: contact.id } });
                await navigate({ to: "/contacts" });
              }}
            />
          </>
        }
      />
      <Details
        items={[
          ["Email", contact.email ? <a key="e" href={`mailto:${contact.email}`} className="text-primary hover:underline">{contact.email}</a> : ""],
          ["Phone", contact.phone],
          ["Address", contact.address],
          ...(!contact.isCompany && contact.companyId
            ? ([["Company", <Link key="c" to="/contacts/$id" params={{ id: contact.companyId }} className="text-primary hover:underline">{contact.companyName}</Link>]] as [string, ReactNode][])
            : []),
        ]}
      />
      {contact.isCompany ? (
        <Section title="People">
          {people.length === 0 ? (
            <p className="text-sm text-muted-foreground">No one linked yet.</p>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-card">
              {people.map((p) => (
                <li key={p.id} className="flex justify-between gap-3 px-4 py-3 text-sm">
                  <Link to="/contacts/$id" params={{ id: p.id }} className="font-medium hover:underline">{p.name}</Link>
                  <span className="text-muted-foreground">{p.email}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      ) : null}
      <Section title="Opportunities" testId="related-opportunities">
        <Related
          rows={opportunities.map((o) => ({ key: o.id, link: <Link to="/opportunities/$id" params={{ id: o.id }} className="font-medium hover:underline">{o.title}</Link>, amount: money(o.expectedRevenue), status: o.status === "open" ? null : o.status, extra: o.status === "open" ? o.stageName : null }))}
        />
      </Section>
      <Section title="Quotations" testId="related-quotes">
        <Related
          rows={quotes.map((q) => ({ key: q.id, link: <Link to="/quotes/$id" params={{ id: q.id }} className="font-medium hover:underline">{q.number}</Link>, amount: money(q.total), status: q.state, extra: formatDate(q.createdAt) }))}
        />
      </Section>
      <Section title="Invoices" testId="related-invoices">
        <Related
          rows={invoices.map((i) => ({ key: i.id, link: <Link to="/invoices/$id" params={{ id: i.id }} className="font-medium hover:underline">{i.number ?? (i.kind === "credit" ? "Draft credit note" : "Draft invoice")}</Link>, amount: money(i.total), status: i.status, extra: formatDate(i.invoiceDate) }))}
        />
      </Section>
      <ContactDialog key={contact.id} open={editing} onOpenChange={setEditing} contact={contact} />
    </AppShell>
  );
}

function Related({ rows }: { rows: { key: string; link: ReactNode; amount: string; status: string | null; extra: string | null }[] }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">None.</p>;
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {rows.map((r) => (
        <li key={r.key} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
          <span className="flex items-center gap-3">
            {r.link}
            {r.extra ? <span className="text-muted-foreground">{r.extra}</span> : null}
          </span>
          <span className="flex items-center gap-3">
            <span className="tabular-nums">{r.amount}</span>
            {r.status ? <StatusBadge status={r.status} /> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
