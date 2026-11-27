import { Mail, Phone, SquareCheck, Star, Users } from "lucide-react";
import { Badge } from "@/client/components/ui/badge";

export const ACTIVITY_TYPES = [
  { value: "call", label: "Call" },
  { value: "meeting", label: "Meeting" },
  { value: "email", label: "Email" },
  { value: "todo", label: "To-do" },
];

export function ActivityIcon({ type }: { type: string }) {
  const Icon = type === "call" ? Phone : type === "meeting" ? Users : type === "email" ? Mail : SquareCheck;
  return <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />;
}

export function TimingBadge({ timing }: { timing: string }) {
  if (timing === "overdue") return <Badge variant="destructive">Overdue</Badge>;
  if (timing === "today") return <Badge variant="warning">Today</Badge>;
  return <Badge variant="outline">Planned</Badge>;
}


export function Priority({ value }: { value: number }) {
  if (!value) return null;
  return (
    <span className="flex text-warning" aria-label={`Priority ${value} of 3`}>
      {Array.from({ length: value }, (_, i) => (
        <Star key={i} className="size-3 fill-current" aria-hidden />
      ))}
    </span>
  );
}
