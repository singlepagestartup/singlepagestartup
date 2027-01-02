"use client";
import { useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@sps/shared-ui-shadcn/select/primitives";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@sps/shared-ui-shadcn/popover";
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandItem,
} from "@sps/shared-ui-shadcn/command";
import { SearchMultiSelect } from "@sps/shared-ui-shadcn/select/SearchMultiSelect";
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";

export type Options = readonly (readonly [string, string])[];
interface Props {
  label: string;
  options: Options;
  value: string;
  onChange: (value: string) => void;
  search?: boolean;
  en?: boolean;
  disabled?: boolean;
  hideLabel?: boolean;
  id?: string;
  name?: string;
}
const field = "grid min-w-0 content-start gap-2 text-sm font-medium";
const button =
  styles.field +
  " flex items-center justify-between gap-2 text-start cursor-pointer";
export function Choice({
  label,
  options,
  value,
  onChange,
  search,
  en,
  disabled,
  hideLabel,
  id,
  name,
}: Props) {
  const [open, setOpen] = useState(false);
  const placeholder = en ? "Select…" : "Выберите…";
  const selected = options.find(([key]) => key === value);
  const trigger = { id, "aria-label": label, className: button, disabled };
  return (
    <div className={field}>
      {!hideLabel && <span>{label}</span>}
      {name && (
        <input type="hidden" name={name} value={value} disabled={disabled} />
      )}
      {search ? (
        <Popover open={open} onOpenChange={setOpen} modal>
          <PopoverTrigger asChild>
            <button
              type="button"
              {...trigger}
              role="combobox"
              aria-expanded={open}
            >
              <span className="truncate">{selected?.[1] || placeholder}</span>
              <ChevronDown
                size={16}
                className="shrink-0 text-muted-foreground"
                aria-hidden
              />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="w-[var(--radix-popover-trigger-width)] min-w-48 max-w-[90vw] bg-card p-0"
            aria-label={label}
          >
            <Command>
              <CommandInput
                aria-label={label}
                placeholder={en ? "Search…" : "Поиск…"}
              />
              <CommandList className="max-h-60">
                <CommandEmpty>
                  {en ? "No matches" : "Ничего не найдено"}
                </CommandEmpty>
                {options.map(([key, text]) => (
                  <CommandItem
                    key={key}
                    value={text + " " + key}
                    aria-label={text}
                    className="min-h-10 cursor-pointer justify-between gap-2 px-3"
                    onSelect={() => {
                      onChange(key);
                      setOpen(false);
                    }}
                  >
                    <span className="break-words">{text}</span>
                    {value === key && <Check size={16} aria-hidden />}
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      ) : (
        <Select
          value={selected ? "v:" + value : ""}
          onValueChange={(key) => onChange(key.slice(2))}
          disabled={disabled}
        >
          <SelectTrigger {...trigger}>
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent className="max-h-72 max-w-[94vw] bg-card text-foreground">
            {options.map(([key, text]) => (
              <SelectItem
                key={key}
                value={"v:" + key}
                className="min-h-10 cursor-pointer"
              >
                {text}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}
export function Relations({
  label,
  options,
  value,
  onChange,
  en,
  action,
}: {
  label: string;
  options: Options;
  value: string[];
  onChange: (ids: string[]) => void;
  en: boolean;
  action?: ReactNode;
}) {
  const items = options.map(([id, text]) => ({ id, label: text }));
  return (
    <div className={field}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>{label}</span>
        {action}
      </div>
      <SearchMultiSelect
        language={en ? "en" : "ru"}
        label={(en ? "Select · " : "Выбрать · ") + label}
        searchLabel={label}
        selected={value.flatMap((id) => items.filter((x) => x.id === id))}
        onChange={(next) => onChange(next.map((item) => item.id))}
        usePage={({ search, offset, limit }) => {
          const results = items.filter((item) =>
            (item.label + " " + item.id)
              .toLowerCase()
              .includes(search.toLowerCase().trim()),
          );
          return {
            items: results.slice(offset, offset + limit),
            total: results.length,
            loading: false,
            error: false,
            retry: () => {},
          };
        }}
      />
    </div>
  );
}
