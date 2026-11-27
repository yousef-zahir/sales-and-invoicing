import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { MoveRight } from "lucide-react";
import { Priority } from "@/client/components/Activity";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { AppShell } from "@/client/components/AppShell";
import { OpportunityDialog } from "@/client/components/OpportunityDialog";
import { PageHeader } from "@/client/components/PageHeader";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { StatusBadge } from "@/client/components/StatusBadge";
import { EmptyState } from "@/client/components/EmptyState";
import { Button } from "@/client/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import { errorMessage, formatDate, formatMoney } from "@/client/lib/format";
import { getBoard, moveOpportunity } from "@/serverFunctions/pipeline";
import { getSession } from "@/serverFunctions/settings";

const search = z.object({
  mine: z.boolean().optional().catch(undefined),
  status: z.enum(["open", "won", "lost"]).optional().catch(undefined),
});

export const Route = createFileRoute("/")({
  validateSearch: search,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [session, board] = await Promise.all([
      getSession(),
      getBoard({ data: { mine: deps.mine ?? false, status: deps.status ?? "open" } }),
    ]);
    return { session, board };
  },
  head: () => ({ meta: [{ title: "Pipeline" }] }),
  component: Pipeline,
});

type Board = Awaited<ReturnType<typeof getBoard>>;
type Opportunity = Board["opportunities"][number];

function Pipeline() {
  const { session, board } = Route.useLoaderData();
  const { mine = false, status = "open" } = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [moved, setMoved] = useState<Record<string, string>>({});
  const money = (cents: number) => formatMoney(cents, session.currency);

  async function move(opportunity: Opportunity, stageId: string) {
    if (opportunity.stageId === stageId) return;
    setMoved((m) => ({ ...m, [opportunity.id]: stageId }));
    try {
      await moveOpportunity({ data: { id: opportunity.id, stageId } });
      await router.invalidate();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setMoved((m) => {
        const { [opportunity.id]: _, ...rest } = m;
        return rest;
      });
    }
  }

  const rows = board.opportunities.map((o) => (moved[o.id] ? { ...o, stageId: moved[o.id]! } : o));

  return (
    <AppShell>
      <PageHeader
        title="Pipeline"
        actions={<Button onClick={() => setCreating(true)}>New opportunity</Button>}
      />
      <div className="flex flex-wrap gap-3">
        <SegmentedToggle
          showLabels
          items={[
            { value: "all", label: "All", icon: null },
            { value: "mine", label: "Mine", icon: null },
          ]}
          value={mine ? "mine" : "all"}
          onChange={(v) => navigate({ search: (s) => ({ ...s, mine: v === "mine" || undefined }) })}
        />
        <SegmentedToggle
          showLabels
          items={[
            { value: "open", label: "Open", icon: null },
            { value: "won", label: "Won", icon: null },
            { value: "lost", label: "Lost", icon: null },
          ]}
          value={status}
          onChange={(v) => navigate({ search: (s) => ({ ...s, status: v === "open" ? undefined : v }) })}
        />
      </div>

      {status === "open" ? (
        <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
          <div className="flex gap-3">
            {board.stages.map((stage) => {
              const cards = rows.filter((o) => o.stageId === stage.id);
              const total = cards.reduce((sum, o) => sum + o.expectedRevenue, 0);
              return (
                <section
                  key={stage.id}
                  data-testid="stage-column"
                  className="flex w-64 shrink-0 flex-col rounded-xl border border-border bg-muted/40"
                >
                  <header className="space-y-0.5 border-b border-border px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="truncate text-sm font-semibold">{stage.name}</h2>
                      <span className="text-xs text-muted-foreground tabular-nums" data-testid="stage-count">
                        {cards.length}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground tabular-nums" data-testid="stage-total">
                      {money(total)}
                    </p>
                  </header>
                  <div
                    data-testid="stage-drop"
                    className={`flex min-h-32 flex-1 flex-col gap-2 p-2 transition-colors ${over === stage.id ? "bg-primary/10" : ""}`}
                    onDragOver={(e) => {
                      if (!dragging) return;
                      e.preventDefault();
                      setOver(stage.id);
                    }}
                    onDragLeave={() => setOver((o) => (o === stage.id ? null : o))}
                    onDrop={(e) => {
                      e.preventDefault();
                      const opportunity = rows.find((o) => o.id === (e.dataTransfer.getData("text/plain") || dragging));
                      setDragging(null);
                      setOver(null);
                      if (opportunity) void move(opportunity, stage.id);
                    }}
                  >
                    {cards.map((o) => (
                      <article
                        key={o.id}
                        data-testid="opportunity-card"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", o.id);
                          e.dataTransfer.effectAllowed = "move";
                          setDragging(o.id);
                        }}
                        onDragEnd={() => {
                          setDragging(null);
                          setOver(null);
                        }}
                        className="cursor-grab space-y-1.5 rounded-lg border border-border bg-card p-3 text-sm shadow-xs active:cursor-grabbing"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to="/opportunities/$id"
                            params={{ id: o.id }}
                            className="min-w-0 font-medium break-words hover:underline"
                          >
                            {o.title}
                          </Link>
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <Button variant="ghost" size="icon-xs" aria-label={`Move ${o.title}`}>
                                  <MoveRight />
                                </Button>
                              }
                            />
                            <DropdownMenuContent align="end">
                              <DropdownMenuGroup>
                              <DropdownMenuLabel>Move to</DropdownMenuLabel>
                              {board.stages
                                .filter((s) => s.id !== o.stageId)
                                .map((s) => (
                                  <DropdownMenuItem key={s.id} onClick={() => void move(o, s.id)}>
                                    {s.name}
                                  </DropdownMenuItem>
                                ))}
                              </DropdownMenuGroup>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                        <p className="truncate text-muted-foreground">{o.contactName}</p>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="tabular-nums">{money(o.expectedRevenue)}</span>
                          <Priority value={o.priority} />
                        </div>
                        {session.admin && o.ownerId !== session.id ? (
                          <p className="truncate text-xs text-muted-foreground">{o.ownerEmail}</p>
                        ) : null}
                      </article>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      ) : rows.length === 0 ? (
        <EmptyState kind="filtered" title={status === "won" ? "No won opportunities" : "No lost opportunities"} />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {rows.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0">
                <Link to="/opportunities/$id" params={{ id: o.id }} className="font-medium hover:underline">
                  {o.title}
                </Link>
                <p className="text-muted-foreground">
                  {o.contactName}
                  {o.closedAt ? ` · ${formatDate(o.closedAt)}` : ""}
                  {o.lostReason ? ` · ${o.lostReason}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="tabular-nums">{money(o.expectedRevenue)}</span>
                <StatusBadge status={o.status} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <OpportunityDialog open={creating} onOpenChange={setCreating} session={session} stages={board.stages} />
    </AppShell>
  );
}

