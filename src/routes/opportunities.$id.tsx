import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { X } from "lucide-react";
import { ACTIVITY_TYPES, ActivityIcon, TimingBadge } from "@/client/components/Activity";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/client/components/AppShell";
import { FormDialog, FormRow } from "@/client/components/FormDialog";
import { OpportunityDialog } from "@/client/components/OpportunityDialog";
import { BackLink } from "@/client/components/BackLink";
import { PageHeader } from "@/client/components/PageHeader";
import { Picker } from "@/client/components/Picker";
import { Details, Section } from "@/client/components/Section";
import { StatusBadge } from "@/client/components/StatusBadge";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Textarea } from "@/client/components/ui/textarea";
import { errorMessage, formatDate, formatMoney, todayIso } from "@/client/lib/format";
import { listStagesFn } from "@/serverFunctions/stages";
import { createQuote } from "@/serverFunctions/documents";
import {
  closeActivity,
  getOpportunity,
  scheduleActivity,
  setOpportunityStatus,
} from "@/serverFunctions/pipeline";
import { getPeople, getSession } from "@/serverFunctions/settings";

export const Route = createFileRoute("/opportunities/$id")({
  loader: async ({ params }) => {
    const [session, data, stages] = await Promise.all([
      getSession(),
      getOpportunity({ data: { id: params.id } }),
      listStagesFn(),
    ]);
    return { session, stages, ...data };
  },
  head: ({ loaderData }) => ({ meta: loaderData ? [{ title: loaderData.opportunity.title }] : [] }),
  component: OpportunityPage,
});

function OpportunityPage() {
  const { session, stages, opportunity, activities, quotes } = Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [losing, setLosing] = useState(false);
  const [reason, setReason] = useState("");
  const [scheduling, setScheduling] = useState(false);
  const [completing, setCompleting] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [quoting, setQuoting] = useState(false);
  const [validUntil, setValidUntil] = useState("");
  const money = (cents: number) => formatMoney(cents, session.currency);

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
        backLink={<BackLink to="/">Pipeline</BackLink>}
        title={opportunity.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={opportunity.status} testId="opportunity-status" />
            {opportunity.status === "open" ? <span>{opportunity.stageName}</span> : null}
          </span>
        }
        actions={
          <>
            <Button variant="outline" onClick={() => setEditing(true)}>Edit</Button>
            {opportunity.status === "open" ? (
              <>
                <Button variant="outline" onClick={() => act(() => setOpportunityStatus({ data: { id: opportunity.id, status: "won" } }))}>
                  Mark won
                </Button>
                <Button variant="outline" onClick={() => setLosing(true)}>Mark lost</Button>
              </>
            ) : (
              <Button variant="outline" onClick={() => act(() => setOpportunityStatus({ data: { id: opportunity.id, status: "open" } }))}>
                Reopen
              </Button>
            )}
            <Button onClick={() => setQuoting(true)}>New quotation</Button>
          </>
        }
      />

      <Details
        items={[
          ["Customer", <Link key="c" to="/contacts/$id" params={{ id: opportunity.contactId }} className="text-primary hover:underline">{opportunity.contactName}</Link>],
          ["Salesperson", opportunity.ownerEmail],
          ["Expected revenue", money(opportunity.expectedRevenue)],
          ["Probability", `${opportunity.probability}%`],
          ["Expected closing", formatDate(opportunity.expectedClose)],
          ["Priority", ["None", "Low", "Medium", "High"][opportunity.priority]],
          ...(opportunity.lostReason ? ([["Lost reason", opportunity.lostReason]] as [string, string][]) : []),
        ]}
      />

      <Section title="Activities" actions={<Button variant="outline" onClick={() => setScheduling(true)}>Schedule activity</Button>}>
        {activities.open.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing planned.</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {activities.open.map((a) => (
              <li key={a.id} data-testid="activity-row" className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <ActivityIcon type={a.type} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{a.summary}</p>
                  <p className="text-muted-foreground">{formatDate(a.dueDate)} · {a.assigneeEmail}</p>
                </div>
                <TimingBadge timing={a.timing} />
                <Button size="sm" variant="outline" onClick={() => { setNote(""); setCompleting(a.id); }}>Done</Button>
                <Button size="icon-sm" variant="ghost" aria-label="Cancel activity" onClick={() => act(() => closeActivity({ data: { id: a.id, state: "cancelled" } }))}>
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Quotations">
        {quotes.length === 0 ? (
          <p className="text-sm text-muted-foreground">None yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {quotes.map((q) => (
              <li key={q.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <Link to="/quotes/$id" params={{ id: q.id }} className="font-medium hover:underline">{q.number}</Link>
                <span className="flex items-center gap-3">
                  <span className="tabular-nums">{money(q.total)}</span>
                  <StatusBadge status={q.state} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="History" testId="history">
        {activities.history.length === 0 ? (
          <p className="text-sm text-muted-foreground">No finished activities.</p>
        ) : (
          <ul className="space-y-3">
            {activities.history.map((a) => (
              <li key={a.id} className="flex gap-3 text-sm">
                <ActivityIcon type={a.type} />
                <div className="min-w-0">
                  <p>
                    <span className="font-medium">{a.summary}</span>{" "}
                    <span className="text-muted-foreground">
                      {a.state === "done" ? "done" : "cancelled"} {formatDate(a.closedAt)} · {a.assigneeEmail}
                    </span>
                  </p>
                  {a.note ? <p className="whitespace-pre-line text-muted-foreground">{a.note}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <OpportunityDialog key={opportunity.id} open={editing} onOpenChange={setEditing} session={session} stages={stages} opportunity={opportunity} />

      <FormDialog
        open={losing}
        onOpenChange={setLosing}
        title="Mark lost"
        submitLabel="Mark lost"
        onSubmit={async () => {
          await setOpportunityStatus({ data: { id: opportunity.id, status: "lost", reason } });
          setReason("");
          await router.invalidate();
        }}
      >
        <FormRow label="Reason" htmlFor="lost-reason">
          <Textarea id="lost-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormRow>
      </FormDialog>

      <FormDialog
        open={completing !== null}
        onOpenChange={(open) => !open && setCompleting(null)}
        title="Mark done"
        submitLabel="Mark done"
        onSubmit={async () => {
          await closeActivity({ data: { id: completing!, state: "done", note } });
          await router.invalidate();
        }}
      >
        <FormRow label="Note" htmlFor="activity-note">
          <Textarea id="activity-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
        </FormRow>
      </FormDialog>

      <ScheduleDialog open={scheduling} onOpenChange={setScheduling} opportunityId={opportunity.id} me={session.id} />

      <FormDialog
        open={quoting}
        onOpenChange={setQuoting}
        title="New quotation"
        description={`For ${opportunity.contactName}`}
        submitLabel="Create"
        onSubmit={async () => {
          const { id } = await createQuote({
            data: { contactId: opportunity.contactId, opportunityId: opportunity.id, validUntil: validUntil || undefined },
          });
          await navigate({ to: "/quotes/$id", params: { id } });
        }}
      >
        <FormRow label="Valid until" htmlFor="quote-valid">
          <Input id="quote-valid" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
        </FormRow>
      </FormDialog>
    </AppShell>
  );
}

function ScheduleDialog({
  open,
  onOpenChange,
  opportunityId,
  me,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  opportunityId: string;
  me: string;
}) {
  const router = useRouter();
  const [people, setPeople] = useState<{ value: string; label: string }[]>([]);
  const [type, setType] = useState<string | null>("todo");
  const [summary, setSummary] = useState("");
  const [dueDate, setDueDate] = useState(todayIso());
  const [assigneeId, setAssigneeId] = useState(me);
  useEffect(() => {
    if (open) void getPeople().then((rows) => setPeople(rows.map((p) => ({ value: p.id, label: p.email }))));
  }, [open]);
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Schedule activity"
      submitLabel="Schedule"
      onSubmit={async () => {
        await scheduleActivity({
          data: { opportunityId, type: (type ?? "todo") as "todo", summary, dueDate, assigneeId },
        });
        setSummary("");
        setType("todo");
        setDueDate(todayIso());
        setAssigneeId(me);
        await router.invalidate();
      }}
    >
      <FormRow label="Type" htmlFor="activity-type">
        <Picker id="activity-type" testId="activity-type-select" value={type} onChange={setType} options={ACTIVITY_TYPES} />
      </FormRow>
      <FormRow label="Summary" htmlFor="activity-summary">
        <Input id="activity-summary" value={summary} onChange={(e) => setSummary(e.target.value)} />
      </FormRow>
      <div className="grid grid-cols-2 gap-3">
        <FormRow label="Due date" htmlFor="activity-due">
          <Input id="activity-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </FormRow>
        <FormRow label="Assigned to" htmlFor="activity-assignee">
          <Picker id="activity-assignee" testId="activity-assignee-select" value={assigneeId} onChange={setAssigneeId} options={people} />
        </FormRow>
      </div>
    </FormDialog>
  );
}

