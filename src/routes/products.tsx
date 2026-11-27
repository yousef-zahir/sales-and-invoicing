import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { AppShell } from "@/client/components/AppShell";
import { EmptyState } from "@/client/components/EmptyState";
import { FormDialog, FormRow } from "@/client/components/FormDialog";
import { PageHeader } from "@/client/components/PageHeader";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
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
import { Textarea } from "@/client/components/ui/textarea";
import { errorMessage, formatMoney, formatRate, num } from "@/client/lib/format";
import { archiveProduct, listProducts, saveProduct } from "@/serverFunctions/products";
import { getSession } from "@/serverFunctions/settings";

const search = z.object({
  q: z.string().optional().catch(undefined),
  archived: z.boolean().optional().catch(undefined),
});

export const Route = createFileRoute("/products")({
  validateSearch: search,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [session, products] = await Promise.all([
      getSession(),
      listProducts({ data: { q: deps.q ?? "", archived: deps.archived ?? false } }),
    ]);
    return { session, products };
  },
  head: () => ({ meta: [{ title: "Products" }] }),
  component: ProductsPage,
});

type Product = Awaited<ReturnType<typeof listProducts>>[number];

function ProductsPage() {
  const { session, products } = Route.useLoaderData();
  const s = Route.useSearch();
  const navigate = useNavigate({ from: "/products" });
  const router = useRouter();
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [q, setQ] = useState(s.q ?? "");

  useEffect(() => {
    if ((s.q ?? "") === q) return;
    const timer = setTimeout(() => navigate({ search: (prev) => ({ ...prev, q: q || undefined }), replace: true }), 200);
    return () => clearTimeout(timer);
  }, [q, s.q, navigate]);

  async function archive(product: Product, archived: boolean) {
    try {
      await archiveProduct({ data: { id: product.id, archived } });
      await router.invalidate();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Products"
        actions={session.admin ? <Button onClick={() => setEditing("new")}>New product</Button> : null}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Input aria-label="Search products" placeholder="Search" className="max-w-xs bg-card" value={q} onChange={(e) => setQ(e.target.value)} />
        <SegmentedToggle
          showLabels
          items={[
            { value: "active", label: "Active", icon: null },
            { value: "archived", label: "Archived", icon: null },
          ]}
          value={s.archived ? "archived" : "active"}
          onChange={(v) => navigate({ search: (prev) => ({ ...prev, archived: v === "archived" || undefined }) })}
        />
      </div>
      {products.length === 0 ? (
        s.q || s.archived ? (
          <EmptyState kind="filtered" title="No matching products" />
        ) : (
          <EmptyState
            title="The catalog is empty"
            description={session.admin ? "Add what you sell, with its price and tax." : "An admin adds what you sell."}
          />
        )
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="text-right">Unit price</TableHead>
                <TableHead className="text-right">Tax</TableHead>
                {session.admin ? <TableHead /> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((p) => (
                <TableRow key={p.id} data-testid="product-row">
                  <TableCell className="whitespace-normal">
                    <p className="font-medium">{p.name}</p>
                    {p.description ? <p className="text-muted-foreground">{p.description}</p> : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(p.unitPrice, session.currency)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatRate(p.taxBp)}</TableCell>
                  {session.admin ? (
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => setEditing(p)}>Edit</Button>
                      <Button variant="ghost" size="sm" onClick={() => archive(p, !p.archived)}>
                        {p.archived ? "Restore" : "Archive"}
                      </Button>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {session.admin ? (
        <ProductDialog
          key={editing === null ? "closed" : editing === "new" ? "new" : editing.id}
          product={editing === "new" ? null : editing}
          open={editing !== null}
          onOpenChange={(open) => !open && setEditing(null)}
        />
      ) : null}
    </AppShell>
  );
}

function ProductDialog({
  product,
  open,
  onOpenChange,
}: {
  product: Product | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(product?.name ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [price, setPrice] = useState(product ? String(product.unitPrice / 100) : "");
  const [tax, setTax] = useState(product ? String(product.taxBp / 100) : "0");
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={product ? "Edit product" : "New product"}
      onSubmit={async () => {
        await saveProduct({
          data: { id: product?.id, name, description, unitPrice: num(price) || 0, taxPercent: num(tax) || 0 },
        });
        await router.invalidate();
      }}
    >
      <FormRow label="Name" htmlFor="product-name">
        <Input id="product-name" value={name} onChange={(e) => setName(e.target.value)} />
      </FormRow>
      <FormRow label="Description" htmlFor="product-description">
        <Textarea id="product-description" value={description} onChange={(e) => setDescription(e.target.value)} />
      </FormRow>
      <div className="grid grid-cols-2 gap-3">
        <FormRow label="Unit price" htmlFor="product-price">
          <Input id="product-price" type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
        </FormRow>
        <FormRow label="Tax (%)" htmlFor="product-tax">
          <Input id="product-tax" type="number" min="0" max="100" step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} />
        </FormRow>
      </div>
    </FormDialog>
  );
}
