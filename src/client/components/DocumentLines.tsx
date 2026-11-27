import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { FormDialog, FormRow } from "@/client/components/FormDialog";
import { Picker } from "@/client/components/Picker";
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
import { formatMoney, formatRate, num } from "@/client/lib/format";

export interface DocumentLine {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  discountBp: number;
  taxBp: number;
  subtotal: number;
}

export interface LineChange {
  lineId?: string;
  productId?: string;
  description?: string;
  quantity: number;
  unitPrice?: number;
  discountPercent?: number;
  taxPercent?: number;
}

/** A document's lines and totals; in a draft, the ways to change them. */
export function DocumentLines({
  lines,
  currency,
  totals,
  editable,
  products = [],
  onSave,
  onRemove,
}: {
  lines: DocumentLine[];
  currency: string;
  totals: { untaxed: number; tax: number; total: number };
  editable: boolean;
  products?: { id: string; name: string; unitPrice: number }[];
  onSave?: (change: LineChange) => Promise<unknown>;
  onRemove?: (lineId: string) => Promise<unknown>;
}) {
  const [adding, setAdding] = useState<"product" | "line" | null>(null);
  const [editing, setEditing] = useState<DocumentLine | null>(null);
  const money = (cents: number) => formatMoney(cents, currency);

  return (
    <div className="space-y-3">
      {editable ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setAdding("product")}>
            Add product
          </Button>
          <Button variant="outline" onClick={() => setAdding("line")}>
            Add line
          </Button>
        </div>
      ) : null}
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
              {editable ? <TableHead className="w-20" /> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.length === 0 ? (
              <TableRow>
                <TableCell colSpan={editable ? 7 : 6} className="py-6 text-center text-muted-foreground">
                  No lines yet.
                </TableCell>
              </TableRow>
            ) : (
              lines.map((line) => (
                <TableRow key={line.id} data-testid="line-row">
                  <TableCell className="whitespace-normal">{line.description}</TableCell>
                  <TableCell className="text-right tabular-nums">{line.quantity}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(line.unitPrice)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {line.discountBp ? formatRate(line.discountBp) : ""}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatRate(line.taxBp)}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(line.subtotal)}</TableCell>
                  {editable ? (
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${line.description}`} onClick={() => setEditing(line)}>
                        <Pencil />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Remove ${line.description}`} onClick={() => onRemove?.(line.id)}>
                        <Trash2 />
                      </Button>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      <Totals currency={currency} {...totals} />
      {editable && onSave ? (
        <>
          <ProductLineDialog
            open={adding === "product"}
            onOpenChange={(open) => setAdding(open ? "product" : null)}
            products={products}
            currency={currency}
            onSave={onSave}
          />
          <FreeLineDialog
            key={editing?.id ?? "new"}
            open={adding === "line" || editing !== null}
            onOpenChange={(open) => {
              if (!open) {
                setAdding(null);
                setEditing(null);
              }
            }}
            line={editing}
            onSave={onSave}
          />
        </>
      ) : null}
    </div>
  );
}

export function Totals({
  currency,
  untaxed,
  tax,
  total,
  extra = [],
}: {
  currency: string;
  untaxed: number;
  tax: number;
  total: number;
  extra?: [string, number, string][];
}) {
  const money = (cents: number) => formatMoney(cents, currency);
  return (
    <dl className="ml-auto grid w-full max-w-xs grid-cols-2 gap-y-1 text-sm">
      <dt className="text-muted-foreground">Untaxed</dt>
      <dd className="text-right tabular-nums" data-testid="untaxed">{money(untaxed)}</dd>
      <dt className="text-muted-foreground">Tax</dt>
      <dd className="text-right tabular-nums" data-testid="tax">{money(tax)}</dd>
      <dt className="font-semibold">Total</dt>
      <dd className="text-right font-semibold tabular-nums" data-testid="total">{money(total)}</dd>
      {extra.map(([label, cents, testId]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-right tabular-nums" data-testid={testId}>{money(cents)}</dd>
        </div>
      ))}
    </dl>
  );
}

function ProductLineDialog({
  open,
  onOpenChange,
  products,
  currency,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  products: { id: string; name: string; unitPrice: number }[];
  currency: string;
  onSave: (change: LineChange) => Promise<unknown>;
}) {
  const [productId, setProductId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState("1");
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setProductId(null);
          setQuantity("1");
        }
        onOpenChange(next);
      }}
      title="Add product"
      submitLabel="Add"
      onSubmit={async () => {
        if (!productId) throw new Error("Pick a product.");
        await onSave({ productId, quantity: num(quantity) });
      }}
    >
      <FormRow label="Product" htmlFor="line-product">
        <Picker
          id="line-product"
          testId="line-product-select"
          value={productId}
          onChange={setProductId}
          options={products.map((p) => ({ value: p.id, label: p.name }))}
          placeholder={products.length ? "Choose a product" : "The catalog is empty"}
        />
      </FormRow>
      <FormRow label="Quantity" htmlFor="line-qty">
        <Input id="line-qty" type="number" step="any" min="0" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
      </FormRow>
      {productId ? (
        <p className="text-sm text-muted-foreground">
          {formatMoney(products.find((p) => p.id === productId)?.unitPrice ?? 0, currency)} each
        </p>
      ) : null}
    </FormDialog>
  );
}

function FreeLineDialog({
  open,
  onOpenChange,
  line,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  line: DocumentLine | null;
  onSave: (change: LineChange) => Promise<unknown>;
}) {
  const [description, setDescription] = useState(line?.description ?? "");
  const [quantity, setQuantity] = useState(String(line?.quantity ?? 1));
  const [price, setPrice] = useState(line ? String(line.unitPrice / 100) : "");
  const [discount, setDiscount] = useState(String((line?.discountBp ?? 0) / 100));
  const [tax, setTax] = useState(String((line?.taxBp ?? 0) / 100));
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={line ? "Edit line" : "Add line"}
      submitLabel={line ? "Save" : "Add"}
      onSubmit={async () => {
        await onSave({
          lineId: line?.id,
          description,
          quantity: num(quantity),
          unitPrice: num(price) || 0,
          discountPercent: num(discount) || 0,
          taxPercent: num(tax) || 0,
        });
        if (!line) {
          setDescription("");
          setQuantity("1");
          setPrice("");
          setDiscount("0");
          setTax("0");
        }
      }}
    >
      <FormRow label="Description" htmlFor="line-description">
        <Input id="line-description" value={description} onChange={(e) => setDescription(e.target.value)} />
      </FormRow>
      <div className="grid grid-cols-2 gap-3">
        <FormRow label="Quantity" htmlFor="line-quantity">
          <Input id="line-quantity" type="number" step="any" min="0" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </FormRow>
        <FormRow label="Unit price" htmlFor="line-price">
          <Input id="line-price" type="number" step="0.01" min="0" value={price} onChange={(e) => setPrice(e.target.value)} />
        </FormRow>
        <FormRow label="Discount (%)" htmlFor="line-discount">
          <Input id="line-discount" type="number" step="0.01" min="0" max="100" value={discount} onChange={(e) => setDiscount(e.target.value)} />
        </FormRow>
        <FormRow label="Tax (%)" htmlFor="line-tax">
          <Input id="line-tax" type="number" step="0.01" min="0" max="100" value={tax} onChange={(e) => setTax(e.target.value)} />
        </FormRow>
      </div>
    </FormDialog>
  );
}
