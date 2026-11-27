import { Badge } from "@/client/components/ui/badge";

type Tone = "secondary" | "info" | "success" | "warning" | "destructive" | "outline";

const LABELS: Record<string, [string, Tone]> = {
  // Quotations
  draft: ["Draft", "outline"],
  sent: ["Sent", "info"],
  accepted: ["Accepted", "success"],
  declined: ["Declined", "destructive"],
  confirmed: ["Sales order", "success"],
  cancelled: ["Cancelled", "secondary"],
  // Invoices
  open: ["Open", "info"],
  partial: ["Partially paid", "warning"],
  paid: ["Paid", "success"],
  credited: ["Credited", "secondary"],
  posted: ["Posted", "secondary"],
  // Opportunities
  won: ["Won", "success"],
  lost: ["Lost", "destructive"],
};

export function statusLabel(status: string): string {
  return LABELS[status]?.[0] ?? status;
}

export function StatusBadge({ status, testId }: { status: string; testId?: string }) {
  const [label, tone] = LABELS[status] ?? [status, "secondary"];
  return (
    <Badge variant={tone} data-testid={testId}>
      {label}
    </Badge>
  );
}
