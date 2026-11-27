import { Link, createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/client/components/AppShell";
import { EmptyState } from "@/client/components/EmptyState";
import { PageHeader } from "@/client/components/PageHeader";
import { Section } from "@/client/components/Section";
import { formatDate } from "@/client/lib/format";
import { myActivities } from "@/serverFunctions/pipeline";
import { ActivityIcon } from "@/client/components/Activity";

export const Route = createFileRoute("/activities")({
  loader: () => myActivities(),
  head: () => ({ meta: [{ title: "My activities" }] }),
  component: ActivitiesPage,
});

const GROUPS = [
  { timing: "overdue", title: "Overdue", testId: "activities-overdue" },
  { timing: "today", title: "Today", testId: "activities-today" },
  { timing: "planned", title: "Upcoming", testId: "activities-upcoming" },
] as const;

function ActivitiesPage() {
  const activities = Route.useLoaderData();
  return (
    <AppShell>
      <PageHeader title="My activities" />
      {activities.length === 0 ? (
        <EmptyState title="Nothing to do" description="Activities assigned to you on opportunities show up here." />
      ) : (
        GROUPS.map((group) => {
          const rows = activities.filter((a) => a.timing === group.timing);
          if (rows.length === 0) return null;
          return (
            <Section key={group.timing} title={`${group.title} (${rows.length})`} testId={group.testId}>
              <ul className="divide-y divide-border rounded-xl border border-border bg-card">
                {rows.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                    <ActivityIcon type={a.type} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{a.summary}</p>
                      <Link to="/opportunities/$id" params={{ id: a.opportunityId }} className="text-muted-foreground hover:text-foreground hover:underline">
                        {a.opportunityTitle}
                      </Link>
                    </div>
                    <span className="shrink-0 text-muted-foreground">{formatDate(a.dueDate)}</span>
                  </li>
                ))}
              </ul>
            </Section>
          );
        })
      )}
    </AppShell>
  );
}
