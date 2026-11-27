import { useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { FormDialog, FormRow } from "@/client/components/FormDialog";
import { Picker } from "@/client/components/Picker";
import { Input } from "@/client/components/ui/input";
import { num } from "@/client/lib/format";
import { pickableContacts } from "@/serverFunctions/contacts";
import { saveOpportunity } from "@/serverFunctions/pipeline";
import { getPeople } from "@/serverFunctions/settings";

export interface OpportunityFields {
  id: string;
  title: string;
  contactId: string;
  contactName: string;
  ownerId: string;
  stageId: string;
  expectedRevenue: number;
  probability: number;
  expectedClose: string | null;
  priority: number;
}

const PRIORITIES = [
  { value: "0", label: "None" },
  { value: "1", label: "Low" },
  { value: "2", label: "Medium" },
  { value: "3", label: "High" },
];

/** Create an opportunity, or edit one when `opportunity` is given. */
export function OpportunityDialog({
  open,
  onOpenChange,
  session,
  stages,
  opportunity,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: { id: string; admin: boolean };
  stages: { id: string; name: string; probability: number }[];
  opportunity?: OpportunityFields;
}) {
  const router = useRouter();
  const [contacts, setContacts] = useState<{ value: string; label: string }[]>([]);
  const [people, setPeople] = useState<{ value: string; label: string }[]>([]);
  const [title, setTitle] = useState(opportunity?.title ?? "");
  const [contactId, setContactId] = useState<string | null>(opportunity?.contactId ?? null);
  const [stageId, setStageId] = useState<string | null>(opportunity?.stageId ?? stages[0]?.id ?? null);
  const [ownerId, setOwnerId] = useState<string>(opportunity?.ownerId ?? session.id);
  const [revenue, setRevenue] = useState(opportunity ? String(opportunity.expectedRevenue / 100) : "");
  const [probability, setProbability] = useState(opportunity ? String(opportunity.probability) : "");
  const [close, setClose] = useState(opportunity?.expectedClose ?? "");
  const [priority, setPriority] = useState(String(opportunity?.priority ?? 0));

  useEffect(() => {
    if (!open) return;
    void pickableContacts({ data: {} }).then((rows) => {
      const options = rows.map((c) => ({ value: c.id, label: c.name }));
      // An archived customer stays on the record it is already on.
      if (opportunity && !options.some((o) => o.value === opportunity.contactId))
        options.unshift({ value: opportunity.contactId, label: opportunity.contactName });
      setContacts(options);
    });
    if (session.admin)
      void getPeople().then((rows) => setPeople(rows.map((p) => ({ value: p.id, label: p.email }))));
  }, [open, session.admin, opportunity]);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={opportunity ? "Edit opportunity" : "New opportunity"}
      onSubmit={async () => {
        if (!contactId) throw new Error("Pick a customer.");
        const saved = await saveOpportunity({
          data: {
            id: opportunity?.id,
            title,
            contactId,
            stageId: stageId ?? undefined,
            ownerId: session.admin ? ownerId : undefined,
            expectedRevenue: num(revenue) || 0,
            probability: probability.trim() === "" ? undefined : num(probability),
            expectedClose: close || null,
            priority: Number(priority),
          },
        });
        await router.invalidate();
        if (!opportunity) {
          setTitle("");
          setContactId(null);
          setRevenue("");
          setProbability("");
          setClose("");
          setPriority("0");
          setStageId(stages[0]?.id ?? null);
        }
        return saved;
      }}
    >
      <FormRow label="Title" htmlFor="opp-title">
        <Input id="opp-title" value={title} onChange={(e) => setTitle(e.target.value)} />
      </FormRow>
      <FormRow label="Customer" htmlFor="opp-contact">
        <Picker id="opp-contact" testId="opportunity-contact-select" value={contactId} onChange={setContactId} options={contacts} placeholder={contacts.length ? "Choose a customer" : "Add a contact first"} />
      </FormRow>
      <div className="grid grid-cols-2 gap-3">
        <FormRow label="Expected revenue" htmlFor="opp-revenue">
          <Input id="opp-revenue" type="number" min="0" step="0.01" value={revenue} onChange={(e) => setRevenue(e.target.value)} />
        </FormRow>
        <FormRow label="Probability (%)" htmlFor="opp-probability">
          <Input
            id="opp-probability"
            type="number"
            min="0"
            max="100"
            step="1"
            placeholder={String(stages.find((s) => s.id === stageId)?.probability ?? "")}
            value={probability}
            onChange={(e) => setProbability(e.target.value)}
          />
        </FormRow>
        <FormRow label="Expected closing" htmlFor="opp-close">
          <Input id="opp-close" type="date" value={close} onChange={(e) => setClose(e.target.value)} />
        </FormRow>
        <FormRow label="Priority" htmlFor="opp-priority">
          <Picker id="opp-priority" testId="opportunity-priority-select" value={priority} onChange={setPriority} options={PRIORITIES} />
        </FormRow>
      </div>
      <FormRow label="Stage" htmlFor="opp-stage">
        <Picker id="opp-stage" testId="opportunity-stage-select" value={stageId} onChange={setStageId} options={stages.map((s) => ({ value: s.id, label: s.name }))} />
      </FormRow>
      {session.admin ? (
        <FormRow label="Salesperson" htmlFor="opp-owner">
          <Picker id="opp-owner" testId="opportunity-owner-select" value={ownerId} onChange={setOwnerId} options={people} />
        </FormRow>
      ) : null}
    </FormDialog>
  );
}

