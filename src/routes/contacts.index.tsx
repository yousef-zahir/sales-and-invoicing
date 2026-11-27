import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Building2, User } from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { AppShell } from "@/client/components/AppShell";
import { ContactDialog } from "@/client/components/ContactDialog";
import { EmptyState } from "@/client/components/EmptyState";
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
import { listContacts } from "@/serverFunctions/contacts";

const search = z.object({
  q: z.string().optional().catch(undefined),
  filter: z.enum(["all", "companies", "people", "archived"]).optional().catch(undefined),
  sort: z.enum(["name", "email", "created"]).optional().catch(undefined),
  dir: z.enum(["asc", "desc"]).optional().catch(undefined),
  page: z.number().int().min(1).optional().catch(undefined),
});

export const Route = createFileRoute("/contacts/")({
  validateSearch: search,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listContacts({ data: deps }),
  head: () => ({ meta: [{ title: "Contacts" }] }),
  component: ContactsPage,
});

function ContactsPage() {
  const { rows, total, pageSize } = Route.useLoaderData();
  const s = Route.useSearch();
  const navigate = useNavigate({ from: "/contacts/" });
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState(s.q ?? "");
  const page = s.page ?? 1;
  const sort = s.sort ?? "name";
  const dir = s.dir ?? "asc";

  useEffect(() => {
    if ((s.q ?? "") === q) return;
    const timer = setTimeout(
      () => navigate({ search: (prev) => ({ ...prev, q: q || undefined, page: undefined }), replace: true }),
      200,
    );
    return () => clearTimeout(timer);
  }, [q, s.q, navigate]);

  function sortBy(column: "name" | "email" | "created") {
    const nextDir = sort === column && dir === "asc" ? "desc" : "asc";
    void navigate({ search: (prev) => ({ ...prev, sort: column, dir: nextDir, page: undefined }) });
  }

  function SortHeader({ column, label }: { column: "name" | "email" | "created"; label: string }) {
    const Arrow = dir === "asc" ? ArrowUp : ArrowDown;
    return (
      <Button variant="ghost" size="sm" className="-ml-2" onClick={() => sortBy(column)}>
        {label}
        {sort === column ? <Arrow aria-hidden /> : null}
      </Button>
    );
  }

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const filtered = Boolean(s.q) || (s.filter ?? "all") !== "all";

  return (
    <AppShell>
      <PageHeader title="Contacts" actions={<Button onClick={() => setCreating(true)}>New contact</Button>} />
      <div className="flex flex-wrap items-center gap-3">
        <Input
          aria-label="Search contacts"
          placeholder="Search"
          className="max-w-xs bg-card"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <SegmentedToggle
          showLabels
          items={[
            { value: "all", label: "All", icon: null },
            { value: "companies", label: "Companies", icon: null },
            { value: "people", label: "People", icon: null },
            { value: "archived", label: "Archived", icon: null },
          ]}
          value={s.filter ?? "all"}
          onChange={(v) => navigate({ search: (prev) => ({ ...prev, filter: v === "all" ? undefined : v, page: undefined }) })}
        />
      </div>
      {rows.length === 0 ? (
        filtered ? (
          <EmptyState kind="filtered" title="No matching contacts" />
        ) : (
          <EmptyState title="No contacts yet" description="Add the companies and people you sell to." />
        )
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead><SortHeader column="name" label="Name" /></TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead><SortHeader column="email" label="Email" /></TableHead>
                  <TableHead>Phone</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((c) => (
                  <TableRow key={c.id} data-testid="contact-row">
                    <TableCell>
                      <Link to="/contacts/$id" params={{ id: c.id }} className="inline-flex items-center gap-2 font-medium hover:underline">
                        {c.isCompany ? <Building2 className="size-4 text-muted-foreground" aria-label="Company" /> : <User className="size-4 text-muted-foreground" aria-label="Person" />}
                        {c.name}
                      </Link>
                    </TableCell>
                    <TableCell>{c.companyName}</TableCell>
                    <TableCell>{c.email}</TableCell>
                    <TableCell>{c.phone}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{from}–{to} of {total}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => navigate({ search: (prev) => ({ ...prev, page: page - 1 > 1 ? page - 1 : undefined }) })}>
                Previous
              </Button>
              <Button variant="outline" size="sm" disabled={to >= total} onClick={() => navigate({ search: (prev) => ({ ...prev, page: page + 1 }) })}>
                Next
              </Button>
            </div>
          </div>
        </div>
      )}
      <ContactDialog open={creating} onOpenChange={setCreating} />
    </AppShell>
  );
}
