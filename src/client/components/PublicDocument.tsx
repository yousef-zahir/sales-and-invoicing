import type { ReactNode } from "react";
import { Totals } from "@/client/components/DocumentLines";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { formatMoney, formatRate } from "@/client/lib/format";

/** A quotation or invoice as the customer sees it, without the member's frame. */
export function PublicDocument({
  company,
  customer,
  title,
  meta,
  lines,
  totals,
  children,
}: {
  company: { name: string; address: string; currency: string };
  customer: { name: string; address: string };
  title: string;
  meta: ReactNode;
  lines: { description: string; quantity: number; unitPrice: number; discountBp: number; taxBp: number; subtotal: number }[];
  totals: { untaxed: number; tax: number; total: number; extra?: [string, number, string][] };
  children?: ReactNode;
}) {
  const money = (cents: number) => formatMoney(cents, company.currency);
  return (
    <div className="h-dvh overflow-y-auto">
      <main className="mx-auto w-full max-w-3xl space-y-8 px-4 py-10 md:px-10">
        <header className="flex flex-wrap justify-between gap-6">
          <div className="space-y-1">
            <p className="font-semibold">{company.name}</p>
            <p className="text-sm whitespace-pre-line text-muted-foreground">{company.address}</p>
          </div>
          <div className="space-y-1 text-sm sm:text-right">
            <p className="text-muted-foreground">For</p>
            <p className="font-medium">{customer.name}</p>
            <p className="whitespace-pre-line text-muted-foreground">{customer.address}</p>
          </div>
        </header>
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <div className="text-sm text-muted-foreground">{meta}</div>
        </div>
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Unit price</TableHead>
                <TableHead className="text-right">Disc.</TableHead>
                <TableHead className="text-right">Tax</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.map((line, index) => (
                <TableRow key={index}>
                  <TableCell className="whitespace-normal">{line.description}</TableCell>
                  <TableCell className="text-right tabular-nums">{line.quantity}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(line.unitPrice)}</TableCell>
                  <TableCell className="text-right tabular-nums">{line.discountBp ? formatRate(line.discountBp) : ""}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatRate(line.taxBp)}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(line.subtotal)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Totals currency={company.currency} {...totals} />
        {children}
      </main>
    </div>
  );
}
