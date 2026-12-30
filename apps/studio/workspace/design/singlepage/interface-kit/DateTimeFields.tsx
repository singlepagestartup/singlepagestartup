import { Calendar } from "@sps/shared-ui-shadcn/calendar";
import { ru } from "react-day-picker/locale/ru";
import { useId, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { twMerge } from "tailwind-merge";
import { Button, Icon, kit } from "./primitives";

export interface IDateBounds {
  firstDate: Date;
  lastDate: Date;
}

export interface IDateTimeValue {
  date?: Date;
  time: string;
}

export interface IDateTimeRange {
  start: IDateTimeValue;
  end: IDateTimeValue;
}

const displayDate = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const calendarNavigation = `inline-grid size-9 cursor-pointer place-items-center rounded-lg hover:bg-[var(--workspace-brand-background)] aria-disabled:cursor-default aria-disabled:opacity-40 ${kit.focus}`;

export function DateField({
  id,
  label,
  value,
  onChange,
  hint,
  bounds,
  invalid,
  otherDate,
}: {
  bounds: IDateBounds;
  invalid?: boolean;
  otherDate?: Date;
  id?: string;
  label: string;
  value?: Date;
  onChange?: (date: Date | undefined) => void;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const { firstDate, lastDate } = bounds;
  const interval =
    value && otherDate && value.getTime() !== otherDate.getTime()
      ? {
          after: value < otherDate ? value : otherDate,
          before: value < otherDate ? otherDate : value,
        }
      : undefined;
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          id={id}
          disabled={!onChange}
          aria-label={`${label}, ${value ? displayDate.format(value) : "выберите дату"}`}
          aria-describedby={hint}
          aria-invalid={invalid || undefined}
          className={`${kit.field} flex items-center justify-between gap-2 text-sm tabular-nums enabled:cursor-pointer ${invalid ? "" : "enabled:hover:border-[var(--workspace-brand-muted)]"}`}
        >
          {value ? displayDate.format(value) : "Выбрать"}
          <Icon name="calendar-blank" size={16} className={kit.muted} />
        </button>
      </Popover.Trigger>
      <Popover.Content
        align="start"
        sideOffset={8}
        collisionPadding={12}
        aria-label={label}
        className="z-[60] max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw_-_1.5rem)] overflow-y-auto rounded-2xl border border-[var(--workspace-brand-line)] bg-[var(--workspace-brand-surface)] p-3 text-[var(--workspace-brand-foreground)] shadow-lg outline-none"
      >
        <Calendar
          mode="single"
          locale={ru}
          autoFocus
          navLayout="around"
          showOutsideDays={false}
          defaultMonth={value ?? otherDate ?? firstDate}
          modifiers={
            interval && otherDate
              ? { endpoint: otherDate, between: interval }
              : undefined
          }
          modifiersClassNames={{
            endpoint:
              "[&>button]:ring-1 [&>button]:ring-[var(--workspace-brand-muted)]",
            between: "bg-[var(--workspace-brand-accent)]/20",
          }}
          selected={value}
          startMonth={firstDate}
          endMonth={lastDate}
          disabled={{ before: firstDate, after: lastDate }}
          onSelect={(next) => {
            onChange?.(next);
            setOpen(false);
          }}
          classNames={{
            caption_label: "font-semibold first-letter:uppercase",
            button_previous: `${calendarNavigation} absolute start-0 top-0`,
            button_next: `${calendarNavigation} absolute end-0 top-0`,
            weekday: `h-8 text-center text-xs font-medium ${kit.muted}`,
            day: "relative h-10 p-0 text-center text-sm focus-within:z-10",
            day_button: `inline-grid size-9 cursor-pointer place-items-center rounded-full tabular-nums hover:bg-[var(--workspace-brand-background)] disabled:cursor-not-allowed disabled:opacity-40 ${kit.focus} focus-visible:-outline-offset-2`,
            selected:
              "[&>button]:bg-[var(--workspace-brand-accent)] [&>button]:font-semibold [&>button]:text-[var(--workspace-brand-on-accent)]",
            today: "[&>button]:underline [&>button]:underline-offset-4",
          }}
        />
        <div className="mt-2 flex justify-end border-t border-[var(--workspace-brand-line)] pt-2">
          <Button
            variant="plain"
            disabled={!value}
            onClick={() => {
              onChange?.(undefined);
              setOpen(false);
            }}
          >
            Очистить дату
          </Button>
        </div>
      </Popover.Content>
    </Popover.Root>
  );
}

// Keep partial edits as text. Parse complete wall-clock values only.
const clockPattern = "([01][0-9]|2[0-3]):[0-5][0-9]";
const validTime = new RegExp(`^${clockPattern}$`);

function formatClock(value: string) {
  return value
    .replace(/^(\d{2})(\d{2})$/, "$1:$2")
    .replace(/^(\d:\d{2})$/, "0$1");
}

interface ITimeFieldProps {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  orderError?: string;
}

export function TimeField({
  id,
  label,
  value,
  onChange,
  orderError,
}: ITimeFieldProps) {
  const hint = useId();
  const [editing, setEditing] = useState(false);
  const invalid =
    !!value && (!editing || value.length >= 5) && !validTime.test(value);

  return (
    <>
      <div className="relative min-w-0">
        <input
          id={id}
          aria-label={label}
          type="text"
          inputMode="numeric"
          placeholder="ЧЧ:ММ"
          pattern={clockPattern}
          autoComplete="off"
          value={value}
          onFocus={(event) => {
            setEditing(true);
            event.currentTarget.select();
          }}
          onChange={(event) => {
            const next = event.currentTarget.value;
            // Do not reinsert a separator or leading zero on Backspace.
            const deleting =
              event.nativeEvent instanceof InputEvent &&
              event.nativeEvent.inputType.startsWith("delete");
            onChange(deleting ? next : formatClock(next));
          }}
          onBlur={() => {
            setEditing(false);
            const formatted = formatClock(value);
            if (value !== formatted) onChange(formatted);
          }}
          aria-invalid={invalid || !!orderError || undefined}
          aria-describedby={invalid ? hint : orderError}
          className={twMerge(kit.field, "pe-10 text-sm tabular-nums")}
        />
        <Icon
          name="clock"
          size={16}
          className={`pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 ${kit.muted}`}
        />
      </div>
      {invalid && (
        <p
          id={hint}
          role="alert"
          className="col-span-full text-xs leading-4 text-[var(--workspace-brand-danger)]"
        >
          Введите время от 00:00 до 23:59.
        </p>
      )}
    </>
  );
}

interface IDateTimeFieldProps {
  legend: string;
  subject: string;
  bounds: IDateBounds;
  value: IDateTimeValue;
  onChange: (value: IDateTimeValue) => void;
  otherDate?: Date;
  dateError?: string;
  timeError?: string;
}

export function DateTimeField({
  legend,
  subject,
  bounds,
  value,
  onChange,
  otherDate,
  dateError,
  timeError,
}: IDateTimeFieldProps) {
  return (
    <fieldset className="@container/pair min-w-0">
      <legend className={`mb-2 ${kit.label}`}>{legend}</legend>
      <div className="grid min-w-0 items-start gap-2 @[16rem]/pair:grid-cols-[minmax(0,1fr)_7rem]">
        <DateField
          bounds={bounds}
          label={`Дата ${subject}`}
          value={value.date}
          onChange={(date) => onChange({ ...value, date })}
          otherDate={otherDate}
          invalid={!!dateError}
          hint={dateError}
        />
        <TimeField
          label={`Время ${subject}`}
          value={value.time}
          onChange={(time) => onChange({ ...value, time })}
          orderError={timeError}
        />
      </div>
    </fieldset>
  );
}

// Compare calendar days and clock minutes independently of the browser's zone.
function minutes({ date, time }: IDateTimeValue) {
  if (!date || !validTime.test(time)) return undefined;
  const [hour, minute] = time.split(":").map(Number);
  return (
    Date.UTC(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      hour,
      minute,
    ) / 60000
  );
}

export function rangeMinutes({ start, end }: IDateTimeRange) {
  const from = minutes(start);
  const to = minutes(end);
  return from === undefined || to === undefined ? undefined : to - from;
}

function durationText(total: number) {
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const minutes = total % 60;
  return [
    days && `${days} дн.`,
    hours && `${hours} ч`,
    minutes && `${minutes} мин`,
  ]
    .filter(Boolean)
    .join(" ");
}

interface IDateTimeRangeProps {
  bounds: IDateBounds;
  value: IDateTimeRange;
  onChange: (value: IDateTimeRange) => void;
}

export function DateTimeRangeField({
  bounds,
  value,
  onChange,
}: IDateTimeRangeProps) {
  const hint = useId();
  const { start, end } = value;
  const duration = rangeMinutes(value);
  const invalid = duration !== undefined && duration <= 0;
  const malformed = [start.time, end.time].some(
    (time) => time && !validTime.test(time),
  );
  const sameDay =
    start.date &&
    end.date &&
    displayDate.format(start.date) === displayDate.format(end.date);

  return (
    <div className="@container/period grid min-w-0 gap-3">
      <div className="grid items-start gap-5 @[38rem]/period:grid-cols-2">
        <DateTimeField
          legend="Начало"
          subject="начала периода"
          bounds={bounds}
          value={start}
          otherDate={end.date}
          onChange={(next) => onChange({ ...value, start: next })}
        />
        <DateTimeField
          legend="Окончание"
          subject="окончания периода"
          bounds={bounds}
          value={end}
          otherDate={start.date}
          onChange={(next) => onChange({ ...value, end: next })}
          dateError={invalid && !sameDay ? hint : undefined}
          timeError={invalid && sameDay ? hint : undefined}
        />
      </div>
      {!malformed && (
        <p
          role="status"
          id={hint}
          className={`text-sm leading-5 ${invalid ? "text-[var(--workspace-brand-danger)]" : kit.muted}`}
        >
          {duration === undefined ? (
            !start.date || !end.date ? (
              "Выберите обе даты."
            ) : (
              "Укажите время начала и окончания."
            )
          ) : invalid ? (
            "Окончание должно быть позже начала."
          ) : (
            <>
              Длительность{" "}
              <span className="ms-1 inline-block font-medium tabular-nums text-[var(--workspace-brand-foreground)]">
                {durationText(duration)}
              </span>
            </>
          )}
        </p>
      )}
    </div>
  );
}
