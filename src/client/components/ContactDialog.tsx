import { useNavigate, useRouter } from "@tanstack/react-router";
import { Building2, User } from "lucide-react";
import { useEffect, useState } from "react";
import { FormDialog, FormRow } from "@/client/components/FormDialog";
import { Picker } from "@/client/components/Picker";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { Input } from "@/client/components/ui/input";
import { Textarea } from "@/client/components/ui/textarea";
import { pickableContacts, saveContact } from "@/serverFunctions/contacts";

export interface ContactFields {
  id: string;
  name: string;
  isCompany: boolean;
  companyId: string | null;
  companyName: string | null;
  email: string;
  phone: string;
  address: string;
}

/** Create a contact (then open it), or edit one. */
export function ContactDialog({
  open,
  onOpenChange,
  contact,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact?: ContactFields;
}) {
  const router = useRouter();
  const navigate = useNavigate();
  const [companies, setCompanies] = useState<{ value: string; label: string }[]>([]);
  const [kind, setKind] = useState<"person" | "company">(contact?.isCompany ? "company" : "person");
  const [name, setName] = useState(contact?.name ?? "");
  const [companyId, setCompanyId] = useState<string | null>(contact?.companyId ?? null);
  const [email, setEmail] = useState(contact?.email ?? "");
  const [phone, setPhone] = useState(contact?.phone ?? "");
  const [address, setAddress] = useState(contact?.address ?? "");

  useEffect(() => {
    if (!open) return;
    void pickableContacts({ data: { companiesOnly: true } }).then((rows) => {
      const options = [
        { value: "", label: "No company" },
        ...rows.filter((c) => c.id !== contact?.id).map((c) => ({ value: c.id, label: c.name })),
      ];
      if (contact?.companyId && !options.some((o) => o.value === contact.companyId))
        options.push({ value: contact.companyId, label: contact.companyName ?? "" });
      setCompanies(options);
    });
  }, [open, contact]);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={contact ? "Edit contact" : "New contact"}
      onSubmit={async () => {
        const saved = await saveContact({
          data: {
            id: contact?.id,
            isCompany: kind === "company",
            name,
            companyId: kind === "person" && companyId ? companyId : null,
            email,
            phone,
            address,
          },
        });
        if (contact) await router.invalidate();
        else await navigate({ to: "/contacts/$id", params: { id: saved.id } });
      }}
    >
      <SegmentedToggle
        showLabels
        items={[
          { value: "person", label: "Person", icon: <User /> },
          { value: "company", label: "Company", icon: <Building2 /> },
        ]}
        value={kind}
        onChange={setKind}
      />
      <FormRow label="Name" htmlFor="contact-name">
        <Input id="contact-name" value={name} onChange={(e) => setName(e.target.value)} />
      </FormRow>
      {kind === "person" ? (
        <FormRow label="Works at" htmlFor="contact-company">
          <Picker id="contact-company" testId="contact-company-select" value={companyId ?? ""} onChange={setCompanyId} options={companies} />
        </FormRow>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <FormRow label="Email" htmlFor="contact-email">
          <Input id="contact-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </FormRow>
        <FormRow label="Phone" htmlFor="contact-phone">
          <Input id="contact-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </FormRow>
      </div>
      <FormRow label="Address" htmlFor="contact-address">
        <Textarea id="contact-address" value={address} onChange={(e) => setAddress(e.target.value)} />
      </FormRow>
    </FormDialog>
  );
}
