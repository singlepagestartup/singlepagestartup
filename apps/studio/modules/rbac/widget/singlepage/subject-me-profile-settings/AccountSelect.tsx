import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@sps/shared-ui-shadcn/select/primitives";

export function AccountSelect(props: {
  id?: string;
  "aria-label": string;
  value: string;
  onValueChange: (value: string) => void;
  options: { value: string; label: string; disabled?: boolean }[];
  className?: string;
}) {
  return (
    <Select value={props.value} onValueChange={props.onValueChange}>
      <SelectTrigger
        id={props.id}
        aria-label={props["aria-label"]}
        className={props.className}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="bg-white text-[#192a21]">
        {props.options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
