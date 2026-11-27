import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";

export interface PickerOption {
  value: string;
  label: string;
}

/** A single choice from a list, labelled by the `<Label htmlFor={id}>` beside it. */
export function Picker({
  id,
  testId,
  value,
  onChange,
  options,
  placeholder = "Choose…",
}: {
  id: string;
  testId: string;
  value: string | null;
  onChange: (value: string) => void;
  options: PickerOption[];
  placeholder?: string;
}) {
  return (
    <Select
      items={options}
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") onChange(next);
      }}
    >
      <SelectTrigger id={id} data-testid={testId} className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
