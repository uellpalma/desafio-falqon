import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type SelectOption = { value: string; label: string };

type SimpleSelectProps = {
  id?: string;
  value: string | null;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  "aria-label"?: string;
};

/**
 * Select de strings sobre o Select do Base UI, que exige `items` e um item `null` como
 * placeholder. Mantém essas regras num lugar só.
 */
export function SimpleSelect({
  id,
  value,
  onValueChange,
  options,
  placeholder = "Selecione",
  disabled,
  invalid,
  className,
  "aria-label": ariaLabel,
}: SimpleSelectProps) {
  const items = [{ value: null, label: placeholder }, ...options];

  return (
    <Select
      items={items}
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange(next);
      }}
      disabled={disabled}
    >
      <SelectTrigger id={id} className={className} aria-invalid={invalid} aria-label={ariaLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
