"use client";

import * as React from "react";
import { cn } from "@sps/shared-frontend-client-utils/cn";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
dayjs.extend(customParseFormat);

import { Button } from "../button";
import { Calendar } from "../calendar";
import { Input, type InputProps } from "../input";

interface IDateTimePickerProps extends Pick<
  InputProps,
  "name" | "id" | "onBlur" | "placeholder" | "aria-describedby" | "aria-invalid"
> {
  value?: Date | string | null;
  onChange: (value: string) => void;
  onClear?: () => void;
  onInvalid?: () => void;
  className?: string;
}

export const DateTimePicker = React.forwardRef<
  HTMLInputElement,
  IDateTimePickerProps
>((props, ref) => {
  const {
    value,
    onChange,
    onClear,
    onInvalid,
    placeholder,
    className,
    ...inputProps
  } = props;
  const [date, setDate] = React.useState<Date | undefined>(
    value && dayjs(value).isValid() ? dayjs(value).toDate() : undefined,
  );
  const [inputValue, setInputValue] = React.useState<string>(
    date ? dayjs(date).format("DD.MM.YYYY HH:mm") : "",
  );
  const [month, setMonth] = React.useState(date ?? new Date());

  React.useEffect(() => {
    if (!value) {
      setDate(undefined);
      setInputValue("");
      return;
    }

    const savedDate = dayjs(value);
    if (savedDate.isValid()) {
      setDate(savedDate.toDate());
      setMonth(savedDate.toDate());
      setInputValue(savedDate.format("DD.MM.YYYY HH:mm"));
    } else {
      setDate(undefined);
    }
  }, [value]);

  const handleDateSelect = (selectedDate: Date | undefined) => {
    if (selectedDate) {
      const newDate = new Date(selectedDate);
      if (date) {
        newDate.setHours(date.getHours());
        newDate.setMinutes(date.getMinutes());
      }
      setDate(newDate);
      setInputValue(dayjs(newDate).format("DD.MM.YYYY HH:mm"));
      onChange(dayjs(newDate).toISOString());
    }
  };

  const handleTimeChange = (type: "hour" | "minute", valueStr: string) => {
    if (date) {
      const newDate = new Date(date);
      if (type === "hour") {
        newDate.setHours(parseInt(valueStr));
      } else if (type === "minute") {
        newDate.setMinutes(parseInt(valueStr));
      }
      setDate(newDate);
      setInputValue(dayjs(newDate).format("DD.MM.YYYY HH:mm"));
      onChange(dayjs(newDate).toISOString());
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInputValue(val);
    if (val === "") {
      setDate(undefined);
      onClear?.();
      return;
    }

    const parsed = dayjs(val, "DD.MM.YYYY HH:mm", true);
    if (parsed.isValid()) {
      setDate(parsed.toDate());
      setMonth(parsed.toDate());
      onChange(parsed.toISOString());
    } else {
      setDate(undefined);
      onInvalid?.();
    }
  };

  const hours = Array.from({ length: 24 }, (_, i) => i);
  const minutes = Array.from({ length: 12 }, (_, i) => i * 5);

  return (
    <div
      className={cn(
        "@container/datetime flex min-w-0 flex-col gap-2 rounded-md border border-input p-2",
        className,
      )}
    >
      <Input
        {...inputProps}
        ref={ref}
        value={inputValue}
        onChange={handleInputChange}
        placeholder={placeholder || "ДД.ММ.ГГГГ ЧЧ:мм"}
        type="text"
        className="mb-2"
      />
      <div className="grid min-w-0 grid-cols-1 gap-3 @min-[15rem]/datetime:grid-cols-2 @min-[36rem]/datetime:grid-cols-[minmax(0,1.5fr)_repeat(2,minmax(0,1fr))]">
        <Calendar
          className="@min-[15rem]/datetime:col-span-2 @min-[36rem]/datetime:col-span-1"
          month={month}
          onMonthChange={setMonth}
          mode="single"
          selected={date}
          onSelect={handleDateSelect}
        />
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-sm font-medium">Hours</p>
          <div className="grid grid-cols-4 gap-1">
            {hours.map((hour) => {
              const selected = date?.getHours() === hour;
              return (
                <Button
                  key={hour}
                  type="button"
                  aria-pressed={selected}
                  variant={selected ? "default" : "ghost"}
                  className="h-8 min-w-0 border border-input p-0 tabular-nums focus-visible:ring-inset"
                  onClick={() => handleTimeChange("hour", hour.toString())}
                >
                  {hour.toString().padStart(2, "0")}
                </Button>
              );
            })}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-sm font-medium">Minutes</p>
          <div className="grid grid-cols-4 gap-1">
            {minutes.map((minute) => {
              const selected = date?.getMinutes() === minute;
              return (
                <Button
                  key={minute}
                  type="button"
                  aria-pressed={selected}
                  variant={selected ? "default" : "ghost"}
                  className="h-8 min-w-0 border border-input p-0 tabular-nums focus-visible:ring-inset"
                  onClick={() => handleTimeChange("minute", minute.toString())}
                >
                  {minute.toString().padStart(2, "0")}
                </Button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
});
DateTimePicker.displayName = "DateTimePicker";
