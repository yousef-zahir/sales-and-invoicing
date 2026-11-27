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
import { Badge } from "@/client/components/ui/badge";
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
import { createInvoice, listInvoices } from "@/serverFunctions/documents";
import { getSession } from "@/serverFunctions/settings";

const FILTERS = ["all", "draft", "open", "partial", "paid", "overdue"] as const;
const search = z.object({ filter: z.enum(FILTERS).optional().catch(undefined) });

export const Route = createFileRoute("/invoices/")({
  validateSearch: search,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [session, list] = await Promise.all([getSession(), listInvoices({ data: { filter: deps.filter ?? "all" } })]);
    return { session, ...list };
  },
  head: () => ({ meta: [{ title: "Invoices" }] }),
  component: InvoicesPage,
});

function InvoicesPage() {
  const { session, rows, totalDue } = Route.useLoaderData();
  const s = Route.useSearch();
  const navigate = useNavigate({ from: "/invoices/" });
  const [creating, setCreating] = useState(false);
  const money = (cents: number) => formatMoney(cents, session.currency);
  return (
    <AppShell>
      <PageHeader
        title="Invoices"
        description={<span>Still due: <span className="font-medium text-foreground tabular-nums" data-testid="total-due">{money(totalDue)}</span></span>}
        actions={<Button onClick={() => setCreating(true)}>New invoice</Button>}
      />
      <SegmentedToggle
        showLabels
        items={[
          { value: "all", label: "All", icon: null },
          { value: "draft", label: "Draft", icon: null },
          { value: "open", label: "Open", icon: null },
          { value: "partial", label: "Partial", icon: null },
          { value: "paid", label: "Paid", icon: null },
          { value: "overdue", label: "Overdue", icon: null },
        ]}
        value={s.filter ?? "all"}
        onChange={(v) => navigate({ search: { filter: v === "all" ? undefined : v } })}
      />
      {rows.length === 0 ? (
        s.filter ? <EmptyState kind="filtered" title="No invoices here" /> : <EmptyState title="No invoices yet" />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Number</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Due</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Amount due</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((i) => (
                <TableRow key={i.id} data-testid="invoice-row">
                  <TableCell>
                    <Link to="/invoices/$id" params={{ id: i.id }} className="font-medium hover:underline">
                      {i.number ?? (i.kind === "credit" ? "Draft credit note" : "Draft invoice")}
                    </Link>
                  </TableCell>
                  <TableCell>{i.contactName}</TableCell>
                  <TableCell>{formatDate(i.invoiceDate)}</TableCell>
                  <TableCell>{i.kind === "invoice" ? formatDate(i.dueDate) : ""}</TableCell>
                  <TableCell className="text-right tabular-nums">{i.kind === "credit" ? `−${money(i.total)}` : money(i.total)}</TableCell>
                  <TableCell className="text-right tabular-nums">{i.status === "draft" || i.kind === "credit" ? "" : money(i.due)}</TableCell>
                  <TableCell>
                    <span className="flex gap-1.5">
                      <StatusBadge status={i.status} />
                      {i.overdue ? <Badge variant="destructive">Overdue</Badge> : null}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <NewInvoiceDialog open={creating} onOpenChange={setCreating} />
    </AppShell>
  );
}

function NewInvoiceDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const [contacts, setContacts] = useState<{ value: string; label: string }[]>([]);
  const [contactId, setContactId] = useState<string | null>(null);
  const [invoiceDate, setInvoiceDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  useEffect(() => {
    if (open) void pickableContacts({ data: {} }).then((rows) => setContacts(rows.map((c) => ({ value: c.id, label: c.name }))));
  }, [open]);
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="New invoice"
      submitLabel="Create"
      onSubmit={async () => {
        if (!contactId) throw new Error("Pick a customer.");
        const { id } = await createInvoice({
          data: { contactId, invoiceDate: invoiceDate || undefined, dueDate: dueDate || undefined },
        });
        await navigate({ to: "/invoices/$id", params: { id } });
      }}
    >
      <FormRow label="Customer" htmlFor="invoice-contact">
        <Picker id="invoice-contact" testId="invoice-contact-select" value={contactId} onChange={setContactId} options={contacts} placeholder={contacts.length ? "Choose a customer" : "Add a contact first"} />
      </FormRow>
      <div className="grid grid-cols-2 gap-3">
        <FormRow label="Invoice date" htmlFor="invoice-date">
          <Input id="invoice-date" type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
        </FormRow>
        <FormRow label="Due date" htmlFor="invoice-due">
          <Input id="invoice-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </FormRow>
      </div>
    </FormDialog>
  );
}
