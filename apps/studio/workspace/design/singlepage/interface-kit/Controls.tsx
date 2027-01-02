import { useId, useRef, useState } from "react";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@sps/shared-ui-shadcn/input-otp";
import { Toggle } from "@sps/shared-ui-shadcn/toggle";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@sps/shared-ui-shadcn/toggle-group";
import { Button, Icon, Keycap, kit, Specimen } from "./primitives";

const choice = `size-8 shrink-0 cursor-pointer rounded-lg p-0 pointer-coarse:size-11 text-[var(--workspace-brand-muted)] hover:bg-[var(--workspace-brand-surface)] hover:text-[var(--workspace-brand-foreground)] data-[state=on]:bg-[var(--workspace-brand-accent)] data-[state=on]:text-[var(--workspace-brand-on-accent)] focus-visible:ring-0 ${kit.focus}`;

function VerificationCode() {
  const [code, setCode] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  return (
    <div className="@container/code grid min-w-0 justify-items-start gap-2">
      <label htmlFor={id} className={kit.label}>
        Код подтверждения
      </label>
      <InputOTP
        ref={input}
        id={id}
        maxLength={6}
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="one-time-code"
        value={code}
        onChange={setCode}
        pasteTransformer={(text) => text.replace(/[\s-]/g, "")}
        containerClassName="gap-1.5 @[20rem]/code:gap-3"
      >
        {[0, 3].map((offset) => (
          <InputOTPGroup key={offset} className="gap-1.5">
            {[offset, offset + 1, offset + 2].map((index) => (
              <InputOTPSlot
                key={index}
                index={index}
                className="h-11 w-[clamp(1.5rem,12cqi,2.75rem)] rounded-lg border border-[var(--workspace-brand-line)] bg-[var(--workspace-brand-surface)] text-lg font-medium tabular-nums ring-[var(--workspace-brand-focus)]"
              />
            ))}
          </InputOTPGroup>
        ))}
      </InputOTP>
      <div className="flex flex-wrap items-center gap-x-4">
        <span className={`text-xs ${kit.muted}`} role="status">
          {code.length === 6 ? "Код введён" : `${code.length} из 6 цифр`}
        </span>
        <Button
          variant="plain"
          className="text-xs"
          disabled={!code}
          onClick={() => {
            setCode("");
            input.current?.focus();
          }}
        >
          Очистить
        </Button>
      </div>
    </div>
  );
}

function AmountField() {
  const [amount, setAmount] = useState("1200");
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  return (
    <div className="grid min-w-0 max-w-xs gap-2">
      <label htmlFor={id} className={kit.label}>
        Стоимость
      </label>
      <div
        className={`flex min-h-12 min-w-0 items-center gap-3 rounded-xl border border-[var(--workspace-brand-line)] bg-[var(--workspace-brand-surface)] p-1 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-[var(--workspace-brand-focus)] ${kit.muted}`}
      >
        <span
          id={id + "-unit"}
          className="inline-grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--workspace-brand-accent)]/30 text-base font-semibold text-[var(--workspace-brand-on-accent)]"
        >
          ₽
        </span>
        <input
          id={id}
          ref={input}
          inputMode="decimal"
          placeholder="0"
          aria-describedby={id + "-unit"}
          value={amount}
          onChange={(event) => {
            if (/^\d{0,9}([,.]\d{0,2})?$/.test(event.target.value))
              setAmount(event.target.value);
          }}
          className="min-w-0 flex-1 bg-transparent py-1 text-base font-medium tabular-nums text-[var(--workspace-brand-foreground)] outline-none"
        />
        <Button
          variant="icon"
          className="size-9 min-h-0 min-w-0 pointer-coarse:size-11 focus-visible:-outline-offset-2"
          aria-label="Очистить стоимость"
          disabled={!amount}
          onClick={() => {
            setAmount("");
            input.current?.focus();
          }}
        >
          <Icon name="x" size={16} />
        </Button>
      </div>
    </div>
  );
}

function Quantity() {
  const [count, setCount] = useState(2);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className={kit.label}>Количество мест</p>
        <p className={`mt-1 text-xs ${kit.muted}`}>От 1 до 8</p>
      </div>
      <div
        role="group"
        aria-label="Количество мест"
        className="inline-flex items-center rounded-xl border border-[var(--workspace-brand-line)]"
      >
        <Button
          variant="icon"
          className="rounded-r-none"
          aria-label="Уменьшить количество"
          disabled={count === 1}
          onClick={() => setCount(count - 1)}
        >
          <Icon name="minus" />
        </Button>
        <output
          aria-label="Выбрано мест"
          className="min-w-12 border-x border-[var(--workspace-brand-line)] px-2 text-center font-medium leading-[44px] tabular-nums"
        >
          {count}
        </output>
        <Button
          variant="icon"
          className="rounded-l-none"
          aria-label="Увеличить количество"
          disabled={count === 8}
          onClick={() => setCount(count + 1)}
        >
          <Icon name="plus" />
        </Button>
      </div>
    </div>
  );
}

function Formatting() {
  const [styles, setStyles] = useState<string[]>(["bold"]);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <ToggleGroup
        type="multiple"
        className="gap-0.5 rounded-xl bg-[var(--workspace-brand-background)] p-1"
        aria-label="Начертание"
        value={styles}
        onValueChange={setStyles}
      >
        <ToggleGroupItem
          value="bold"
          aria-label="Полужирный"
          className={choice}
        >
          <Icon name="text-b" size={16} />
        </ToggleGroupItem>
        <ToggleGroupItem value="italic" aria-label="Курсив" className={choice}>
          <Icon name="text-italic" size={16} />
        </ToggleGroupItem>
      </ToggleGroup>
      <p
        className={`${styles.includes("bold") ? "font-bold" : ""} ${styles.includes("italic") ? "italic" : ""}`}
      >
        План на следующую неделю
      </p>
    </div>
  );
}

function Favorite() {
  const [pinned, setPinned] = useState(false);
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-[var(--workspace-brand-line)] p-3">
      <Icon name="file-text" className={kit.muted} />
      <div className="grid min-w-0 flex-1 gap-1">
        <p className={kit.label}>План проекта</p>
        <p role="status" className={`text-xs ${kit.muted}`}>
          {pinned ? "В избранном" : "Документ"}
        </p>
      </div>
      <Toggle
        aria-label="В избранном"
        pressed={pinned}
        onPressedChange={setPinned}
        className={`${choice} hover:bg-[var(--workspace-brand-background)]`}
      >
        <Icon name="star" size={16} />
      </Toggle>
    </div>
  );
}

export default function Controls() {
  return (
    <div className="@container/controls grid min-w-0 gap-4 [overflow-wrap:anywhere]">
      <Specimen
        inline
        id="input-otp"
        title="Одноразовый код"
        description="Введите шесть цифр или вставьте их целиком. Для примера используйте вымышленный код."
      >
        <VerificationCode />
      </Specimen>
      <Specimen
        inline
        id="input-group"
        title="Поле с дополнениями"
        description="Сумма меняется в поле. Валюта остаётся видимой при вводе и очистке."
      >
        <AmountField />
      </Specimen>
      <Specimen
        inline
        id="button-group"
        title="Группа кнопок"
        description="Две кнопки меняют общее значение. На границе диапазона одна из них становится недоступной."
      >
        <Quantity />
      </Specimen>
      <Specimen
        inline
        id="toggle-group"
        title="Группа переключателей"
        description="Выберите одно или два начертания. Изменения видны на строке текста."
      >
        <Formatting />
      </Specimen>
      <Specimen
        inline
        id="toggle"
        title="Кнопка с двумя состояниями"
        description="Звезда добавляет запись в избранное и убирает её оттуда. Подпись показывает результат."
      >
        <Favorite />
      </Specimen>
      <Specimen
        inline
        id="kbd"
        title="Сочетания клавиш"
        description="Каждая клавиша имеет отдельную подпись. Эти сочетания работают в разделе «Диалог»."
      >
        <dl className="divide-y divide-[var(--workspace-brand-line)] text-sm">
          {["Отправить сообщение", "Начать новую строку"].map(
            (label, index) => (
              <div
                key={label}
                className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
              >
                <dt>{label}</dt>
                <dd className={`inline-flex items-center gap-1.5 ${kit.muted}`}>
                  {index === 1 && (
                    <>
                      <Keycap>Shift</Keycap>+
                    </>
                  )}
                  <Keycap>Enter</Keycap>
                </dd>
              </div>
            ),
          )}
        </dl>
      </Specimen>
    </div>
  );
}
