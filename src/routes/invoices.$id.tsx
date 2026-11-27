import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AppShell } from "@/client/components/AppShell";
import { BackLink } from "@/client/components/BackLink";
import { ConfirmButton } from "@/client/components/ConfirmButton";
import { CopyButton } from "@/client/components/CopyButton";
import { DocumentLines, Totals, type LineChange } from "@/client/components/DocumentLines";
import { FormDialog, FormRow } from "@/client/components/FormDialog";
import { PageHeader } from "@/client/components/PageHeader";
import { Picker } from "@/client/components/Picker";
import { Details, Section } from "@/client/components/Section";
import { StatusBadge } from "@/client/components/StatusBadge";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { errorMessage, formatDate, formatMoney, num, todayIso } from "@/client/lib/format";
import {
  createCreditNote,
  deleteDraftInvoice,
  getInvoice,
  postInvoice,
  registerPayment,
  removeInvoiceLine,
  saveInvoiceDates,
  saveInvoiceLine,
} from "@/serverFunctions/documents";
import { listProducts } from "@/serverFunctions/products";
import { getSession } from "@/serverFunctions/settings";

export const Route = createFileRoute("/invoices/$id")({
  loader: async ({ params }) => {
    const [session, invoice, products] = await Promise.all([
      getSession(),
      getInvoice({ data: { id: params.id } }),
      listProducts({ data: {} }),
    ]);
    return { session, invoice, products };
  },
  head: ({ loaderData }) => ({ meta: loaderData ? [{ title: loaderData.invoice.number ?? "Draft" }] : [] }),
  component: InvoicePage,
});

const METHODS = [
  { value: "bank", label: "Bank transfer" },
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "check", label: "Check" },
  { value: "other", label: "Other" },
];

function InvoicePage() {
  const { session, invoice, products } = Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();
  const [invoiceDate, setInvoiceDate] = useState(invoice.invoiceDate);
  const [dueDate, setDueDate] = useState(invoice.dueDate);
  const [paying, setPaying] = useState(false);
  const draft = invoice.state === "draft";
  const credit = invoice.kind === "credit";
  const money = (cents: number) => formatMoney(cents, session.currency);
  const title = invoice.number ?? (credit ? "Draft credit note" : "Draft invoice");

  async function act(work: () => Promise<unknown>) {
    try {
      await work();
      await router.invalidate();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <AppShell>
      <PageHeader
        backLink={<BackLink to="/invoices">Invoices</BackLink>}
        title={title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {credit ? <span>Credit note</span> : null}
            <StatusBadge status={invoice.status} testId="invoice-status" />
            {invoice.overdue ? <Badge variant="destructive" data-testid="invoice-overdue">Overdue</Badge> : null}
          </span>
        }
        actions={
          draft ? (
            <>
              <ConfirmButton
                label="Delete"
                title={`Delete this draft?`}
                destructive
                variant="outline"
                onConfirm={async () => {
                  await deleteDraftInvoice({ data: { id: invoice.id } });
                  await navigate({ to: "/invoices" });
                }}
              />
              <ConfirmButton
                label="Post"
                variant="default"
                title={`Post this ${credit ? "credit note" : "invoice"}?`}
                description="It gets its number and can no longer be changed."
                onConfirm={async () => {
                  await postInvoice({ data: { id: invoice.id } });
                  await router.invalidate();
                }}
              />
            </>
          ) : !credit ? (
            <>
              {invoice.due > 0 ? (
                <Button
                  variant="outline"
                  onClick={() =>
                    act(async () => {
                      const { id } = await createCreditNote({ data: { invoiceId: invoice.id } });
                      await navigate({ to: "/invoices/$id", params: { id } });
                    })
                  }
                >
                  Credit note
                </Button>
              ) : null}
              {invoice.due > 0 ? <Button onClick={() => setPaying(true)}>Register payment</Button> : null}
            </>
          ) : null
        }
      />

      {invoice.link ? (
        <Section title="Customer link">
          <div className="flex flex-wrap items-center gap-2">
            <Input readOnly value={invoice.link} data-testid="customer-link" aria-label="Customer link" className="max-w-xl flex-1 bg-card" />
            <CopyButton value={invoice.link} successMessage="Link copied" label="Copy link" size="default" />
          </div>
        </Section>
      ) : null}

      <Details
        items={[
          ["Customer", <Link key="c" to="/contacts/$id" params={{ id: invoice.contactId }} className="text-primary hover:underline">{invoice.contactName}</Link>],
          ...(credit
            ? ([["Credits", invoice.reversesId ? <Link key="r" to="/invoices/$id" params={{ id: invoice.reversesId }} className="text-primary hover:underline">{invoice.reversesNumber}</Link> : ""]] as [string, ReactNode][])
            : ([["Sales order", invoice.quoteId ? <Link key="q" to="/quotes/$id" params={{ id: invoice.quoteId }} className="text-primary hover:underline">{invoice.quoteNumber}</Link> : ""]] as [string, ReactNode][])),
          ["Invoice date", formatDate(invoice.invoiceDate)],
          ...(credit ? [] : ([["Due date", formatDate(invoice.dueDate)]] as [string, ReactNode][])),
          ["Salesperson", invoice.ownerEmail],
        ]}
      />

      {draft ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void act(() => saveInvoiceDates({ data: { id: invoice.id, invoiceDate, dueDate: credit ? invoiceDate : dueDate } }));
          }}
        >
          <div className="grid gap-1.5">
            <label htmlFor="edit-invoice-date" className="text-sm font-medium">Invoice date</label>
            <Input id="edit-invoice-date" type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className="bg-card" />
          </div>
          {credit ? null : (
            <div className="grid gap-1.5">
              <label htmlFor="edit-due-date" className="text-sm font-medium">Due date</label>
              <Input id="edit-due-date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="bg-card" />
            </div>
          )}
          <Button type="submit" variant="outline">Save dates</Button>
        </form>
      ) : null}

      <Section title="Lines">
        <DocumentLines
          lines={invoice.lines}
          currency={session.currency}
          totals={invoice}
          editable={draft}
          products={products}
          onSave={async (change: LineChange) => {
            await saveInvoiceLine({ data: { documentId: invoice.id, ...change } });
            await router.invalidate();
          }}
          onRemove={(lineId) => act(() => removeInvoiceLine({ data: { documentId: invoice.id, lineId } }))}
        />
      </Section>

      {!draft && !credit ? (
        <Section title="Payments">
          {invoice.payments.length === 0 && invoice.credits.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payments yet.</p>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-card">
              {invoice.payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span>
                    {formatDate(p.date)} · {METHODS.find((m) => m.value === p.method)?.label}
                    {p.memo ? <span className="text-muted-foreground"> · {p.memo}</span> : null}
                  </span>
                  <span className="tabular-nums">{money(p.amount)}</span>
                </li>
              ))}
              {invoice.credits.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                  <Link to="/invoices/$id" params={{ id: c.id }} className="hover:underline">
                    {c.number ?? "Draft credit note"}
                  </Link>
                  <span className="tabular-nums">{c.state === "posted" ? money(c.total) : "Not posted"}</span>
                </li>
              ))}
            </ul>
          )}
          <Totals
            currency={session.currency}
            untaxed={invoice.untaxed}
            tax={invoice.tax}
            total={invoice.total}
            extra={[
              ["Paid", invoice.paid, "amount-paid"],
              ["Credited", invoice.credited, "amount-credited"],
              ["Amount due", invoice.due, "amount-due"],
            ]}
          />
        </Section>
      ) : null}

      <PaymentDialog open={paying} onOpenChange={setPaying} invoiceId={invoice.id} due={invoice.due} />
    </AppShell>
  );
}

function PaymentDialog({ open, onOpenChange, invoiceId, due }: { open: boolean; onOpenChange: (open: boolean) => void; invoiceId: string; due: number }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayIso());
  const [method, setMethod] = useState("bank");
  const [memo, setMemo] = useState("");
  useEffect(() => {
    if (open) setAmount(String(due / 100));
  }, [open, due]);
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Register payment"
      submitLabel="Record payment"
      onSubmit={async () => {
        await registerPayment({ data: { invoiceId, amount: num(amount) || 0, date, method: method as "bank", memo } });
        setMemo("");
        await router.invalidate();
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <FormRow label="Amount" htmlFor="payment-amount">
          <Input id="payment-amount" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </FormRow>
        <FormRow label="Date" htmlFor="payment-date">
          <Input id="payment-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </FormRow>
      </div>
      <FormRow label="Method" htmlFor="payment-method">
        <Picker id="payment-method" testId="payment-method-select" value={method} onChange={setMethod} options={METHODS} />
      </FormRow>
      <FormRow label="Memo" htmlFor="payment-memo">
        <Input id="payment-memo" value={memo} onChange={(e) => setMemo(e.target.value)} />
      </FormRow>
    </FormDialog>
  );
}
