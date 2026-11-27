import { createFileRoute } from "@tanstack/react-router";
import { PublicDocument } from "@/client/components/PublicDocument";
import { statusLabel } from "@/client/components/StatusBadge";
import { formatDate } from "@/client/lib/format";
import { getPublicInvoice } from "@/serverFunctions/public";

// The customer's read-only view of a posted invoice or credit note. Public:
// the link's token is the key (everyapp.config.ts).
export const Route = createFileRoute("/i/$token")({
  loader: ({ params }) => getPublicInvoice({ data: { token: params.token } }),
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData ? `${loaderData.number}` : "Invoice" }, { name: "robots", content: "noindex" }],
  }),
  component: PublicInvoice,
});

function PublicInvoice() {
  const invoice = Route.useLoaderData();
  const credit = invoice.kind === "credit";
  return (
    <PublicDocument
      company={invoice.company}
      customer={invoice.customer}
      title={`${credit ? "Credit note" : "Invoice"} ${invoice.number}`}
      meta={
        credit
          ? `${formatDate(invoice.invoiceDate)}${invoice.reversesNumber ? ` · credits ${invoice.reversesNumber}` : ""}`
          : `${formatDate(invoice.invoiceDate)} · due ${formatDate(invoice.dueDate)} · ${invoice.overdue ? "Overdue" : statusLabel(invoice.status)}`
      }
      lines={invoice.lines}
      totals={{
        ...invoice,
        extra: credit
          ? []
          : [
              ["Paid", invoice.paid, "amount-paid"],
              ...(invoice.credited ? ([["Credited", invoice.credited, "amount-credited"]] as [string, number, string][]) : []),
              ["Amount due", invoice.due, "amount-due"],
            ],
      }}
    />
  );
}
