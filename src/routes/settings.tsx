import { createFileRoute, useRouter } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/client/components/AppShell";
import { ConfirmButton } from "@/client/components/ConfirmButton";
import { EmptyState } from "@/client/components/EmptyState";
import { FormDialog, FormRow } from "@/client/components/FormDialog";
import { PageHeader } from "@/client/components/PageHeader";
import { Section } from "@/client/components/Section";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Textarea } from "@/client/components/ui/textarea";
import { errorMessage, num } from "@/client/lib/format";
import { deleteStage, getSettings, moveStage, saveCompany, saveStage } from "@/serverFunctions/settings";

export const Route = createFileRoute("/settings")({
  loader: () => getSettings(),
  head: () => ({ meta: [{ title: "Settings" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const settings = Route.useLoaderData();
  return (
    <AppShell>
      <PageHeader title="Settings" />
      {settings.admin ? (
        <>
          <CompanyForm company={settings.company} />
          <Stages stages={settings.stages} />
        </>
      ) : (
        <div data-testid="admin-only">
          <EmptyState kind="error" title="Only admins can open settings" description="Ask an owner or admin of your organization." />
        </div>
      )}
    </AppShell>
  );
}

function CompanyForm({ company }: { company: { name: string; address: string; currency: string } }) {
  const router = useRouter();
  const [name, setName] = useState(company.name);
  const [address, setAddress] = useState(company.address);
  const [currency, setCurrency] = useState(company.currency);
  const [busy, setBusy] = useState(false);
  return (
    <Section title="Company">
      <form
        className="grid max-w-lg gap-4 rounded-xl border border-border bg-card p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await saveCompany({ data: { name, address, currency } });
            await router.invalidate();
            toast.success("Company saved");
          } catch (error) {
            toast.error(errorMessage(error));
          } finally {
            setBusy(false);
          }
        }}
      >
        <FormRow label="Company name" htmlFor="company-name">
          <Input id="company-name" value={name} onChange={(e) => setName(e.target.value)} />
        </FormRow>
        <FormRow label="Address" htmlFor="company-address">
          <Textarea id="company-address" value={address} onChange={(e) => setAddress(e.target.value)} />
        </FormRow>
        <FormRow label="Currency" htmlFor="company-currency">
          <Input id="company-currency" className="max-w-28 uppercase" maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value)} />
        </FormRow>
        <div>
          <Button type="submit" disabled={busy}>Save company</Button>
        </div>
      </form>
    </Section>
  );
}

type Stage = { id: string; name: string; probability: number };

function Stages({ stages }: { stages: Stage[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Stage | "new" | null>(null);
  async function act(work: () => Promise<unknown>) {
    try {
      await work();
      await router.invalidate();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <Section title="Pipeline stages" actions={<Button variant="outline" onClick={() => setEditing("new")}>Add stage</Button>}>
      <ol className="divide-y divide-border rounded-xl border border-border bg-card">
        {stages.map((stage, index) => (
          <li key={stage.id} data-testid="stage-row" className="flex items-center gap-3 px-4 py-2 text-sm">
            <span className="min-w-0 flex-1 font-medium">{stage.name}</span>
            <span className="text-muted-foreground tabular-nums">{stage.probability}%</span>
            <span className="flex">
              <Button variant="ghost" size="icon-sm" aria-label={`Move ${stage.name} up`} disabled={index === 0} onClick={() => act(() => moveStage({ data: { id: stage.id, direction: "up" } }))}>
                <ArrowUp />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={`Move ${stage.name} down`} disabled={index === stages.length - 1} onClick={() => act(() => moveStage({ data: { id: stage.id, direction: "down" } }))}>
                <ArrowDown />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={`Edit ${stage.name}`} onClick={() => setEditing(stage)}>
                <Pencil />
              </Button>
              <ConfirmButton
                label="Delete"
                aria-label={`Delete ${stage.name}`}
                icon={<Trash2 />}
                variant="ghost"
                destructive
                title={`Delete the ${stage.name} stage?`}
                onConfirm={async () => {
                  await deleteStage({ data: { id: stage.id } });
                  await router.invalidate();
                }}
              />
            </span>
          </li>
        ))}
      </ol>
      <StageDialog
        key={editing === null ? "closed" : editing === "new" ? "new" : editing.id}
        stage={editing === "new" ? null : editing}
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      />
    </Section>
  );
}

function StageDialog({ stage, open, onOpenChange }: { stage: Stage | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [name, setName] = useState(stage?.name ?? "");
  const [probability, setProbability] = useState(String(stage?.probability ?? 10));
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={stage ? "Edit stage" : "Add stage"}
      onSubmit={async () => {
        await saveStage({ data: { id: stage?.id, name, probability: Math.round(num(probability) || 0) } });
        await router.invalidate();
      }}
    >
      <FormRow label="Name" htmlFor="stage-name">
        <Input id="stage-name" value={name} onChange={(e) => setName(e.target.value)} />
      </FormRow>
      <FormRow label="Default probability (%)" htmlFor="stage-probability">
        <Input id="stage-probability" type="number" min="0" max="100" step="1" value={probability} onChange={(e) => setProbability(e.target.value)} />
      </FormRow>
    </FormDialog>
  );
}
