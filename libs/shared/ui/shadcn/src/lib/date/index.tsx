"use client";

import * as React from "react";
import { cn } from "@sps/shared-frontend-client-utils/cn";
import { Calendar } from "../calendar";
import { Input, type InputProps } from "../input";

interface IDatePickerProps extends Pick<
  InputProps,
  | "id"
  | "name"
  | "onBlur"
  | "placeholder"
  | "disabled"
  | "aria-describedby"
  | "aria-invalid"
> {
  value?: Date | null;
  onChange: (value: Date | null) => void;
  className?: string;
}

function formatDateInput(date: Date | undefined) {
  return date?.toISOString().slice(0, 10).split("-").reverse().join(".") ?? "";
}

function parseDateInput(value: string) {
  const parts = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  if (!parts) return new Date(NaN);

  const [, day, month, year] = parts;
  const date = new Date(`${year}-${month}-${day}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && formatDateInput(date) === value
    ? date
    : new Date(NaN);
}

const DatePicker = React.forwardRef<HTMLInputElement, IDatePickerProps>(
  (
    { value, onChange, className, disabled, placeholder, ...inputProps },
    ref,
  ) => {
    const invalid = value != null && Number.isNaN(value.getTime());
    const selected = invalid ? undefined : (value ?? undefined);
    const [draft, setDraft] = React.useState("");
    const [today] = React.useState(() => {
      const now = new Date();
      return new Date(
        Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
      );
    });
    const [month, setMonth] = React.useState(selected ?? today);

    React.useEffect(() => {
      if (selected) setMonth(selected);
    }, [selected]);

    return (
      <div
        className={cn(
          "flex min-w-0 flex-col gap-3 rounded-md border border-input p-2",
          className,
        )}
      >
        <Input
          {...inputProps}
          ref={ref}
          type="text"
          placeholder={placeholder ?? "DD.MM.YYYY"}
          disabled={disabled}
          value={invalid ? draft : formatDateInput(selected)}
          onChange={(event) => {
            const text = event.target.value;
            setDraft(text);
            onChange(text === "" ? null : parseDateInput(text));
          }}
        />
        <Calendar
          className="max-w-sm"
          timeZone="UTC"
          today={today}
          mode="single"
          month={month}
          onMonthChange={setMonth}
          selected={selected}
          disabled={disabled}
          onSelect={(date) =>
            onChange(date ? new Date(date.toISOString().slice(0, 10)) : null)
          }
        />
      </div>
    );
  },
);
DatePicker.displayName = "DatePicker";

export { DatePicker };
