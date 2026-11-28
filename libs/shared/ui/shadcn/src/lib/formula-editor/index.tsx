"use client";

import {
  useCallback,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefCallback,
  type TextareaHTMLAttributes,
} from "react";
import { CircleHelp } from "lucide-react";
import { PopoverAnchor } from "@radix-ui/react-popover";
import { cn } from "@sps/shared-frontend-client-utils/cn";
import { Popover, PopoverContent, PopoverTrigger } from "../popover";

export interface IFormulaEditorParameter {
  name: string;
  label: string;
  unit: string;
  source: string;
  description: string;
  value?: string;
}

export interface IFormulaEditorProps extends Pick<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  "name" | "onBlur" | "required" | "disabled" | "placeholder" | "rows"
> {
  label: string;
  language?: string;
  className?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  inputRef?: RefCallback<HTMLTextAreaElement>;
  error?: string;
  parameters: readonly IFormulaEditorParameter[];
  resolveParameter?: (name: string) => IFormulaEditorParameter | undefined;
}

interface IMarkedParameter {
  start: number;
  end: number;
  parameter: IFormulaEditorParameter;
}

// Both layers must have identical text metrics and scroll gutters. Chip styling
// does not affect glyph positions, so the native caret and selection stay aligned.
const textLayer =
  "box-border w-full whitespace-pre-wrap break-words px-3 py-2 text-left font-mono text-base font-normal leading-6 tracking-normal [font-variant-ligatures:none] [scrollbar-gutter:stable] [tab-size:4] sm:text-sm";

function ParameterDetails({
  parameter,
  ru,
}: {
  parameter: IFormulaEditorParameter;
  ru: boolean;
}) {
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <code className="break-all rounded-sm bg-muted px-1 font-mono text-xs underline decoration-dotted underline-offset-2">
          {parameter.name}
        </code>
        {parameter.label !== parameter.name && (
          <span className="font-semibold">{parameter.label}</span>
        )}
      </div>
      <p>{parameter.description}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-muted-foreground">
        <dt>{ru ? "Единица" : "Unit"}</dt>
        <dd>{parameter.unit}</dd>
        <dt>{ru ? "Источник" : "Source"}</dt>
        <dd>{parameter.source}</dd>
        {parameter.value !== undefined && (
          <>
            <dt>{ru ? "Значение" : "Value"}</dt>
            <dd>{parameter.value}</dd>
          </>
        )}
      </dl>
    </>
  );
}

export function FormulaEditor(props: IFormulaEditorProps) {
  const id = useId();
  const fieldArea = useRef<HTMLDivElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(props.defaultValue ?? "");
  const [hovered, setHovered] = useState<string>();
  const [inspected, setInspected] = useState<string>();
  const [helpOpen, setHelpOpen] = useState(false);
  const ru = props.language === "ru";
  const helpLabel = ru ? "Параметры формулы" : "Formula parameters";
  const value = props.value ?? draft;
  const displayedValue = value.replace(/\r\n?/g, "\n");
  const parameters = new Map(
    props.parameters.map((parameter) => [parameter.name, parameter]),
  );
  const resolve = (name: string) =>
    parameters.get(name) ?? props.resolveParameter?.(name);
  const markers: IMarkedParameter[] = [];
  const text: ReactNode[] = [];
  let offset = 0;
  for (const match of displayedValue.matchAll(/[A-Za-z0-9_]+/g)) {
    const name = match[0];
    const parameter = resolve(name);
    if (!parameter) {
      continue;
    }
    parameters.set(name, parameter);
    const start = match.index;
    const end = start + name.length;
    markers.push({ start, end, parameter });
    text.push(displayedValue.slice(offset, start));
    text.push(
      <span
        key={start}
        data-formula-parameter={name}
        className="box-decoration-clone rounded-sm bg-muted underline decoration-muted-foreground decoration-dotted underline-offset-2"
      >
        {name}
      </span>,
    );
    offset = end;
  }
  text.push(displayedValue.slice(offset));

  const activeName = hovered ?? inspected;
  const active = activeName && !helpOpen ? resolve(activeName) : undefined;

  const syncScroll = useCallback((input: HTMLTextAreaElement) => {
    if (mirror.current) {
      mirror.current.scrollTop = input.scrollTop;
      mirror.current.scrollLeft = input.scrollLeft;
    }
  }, []);

  function inspectSelection(input: HTMLTextAreaElement) {
    const { selectionStart, selectionEnd } = input;
    setInspected(
      selectionStart === selectionEnd
        ? markers.find(
            (marker) =>
              marker.start <= selectionStart && selectionStart <= marker.end,
          )?.parameter.name
        : undefined,
    );
  }

  function dismissParameter() {
    setHovered(undefined);
    setInspected(undefined);
  }

  function pointerParameter(x: number, y: number) {
    const tokens = mirror.current?.querySelectorAll<HTMLElement>(
      "[data-formula-parameter]",
    );
    if (tokens) {
      for (const token of tokens) {
        if (
          Array.from(token.getClientRects()).some(
            (box) =>
              box.left <= x &&
              x <= box.right &&
              box.top <= y &&
              y <= box.bottom,
          )
        ) {
          return token.dataset["formulaParameter"];
        }
      }
    }
    return undefined;
  }

  return (
    <div className={cn("grid min-w-0 gap-2 text-sm", props.className)}>
      <div className="flex min-w-0 items-center gap-1.5">
        <label htmlFor={id} className="font-medium">
          {props.label}
        </label>
        <Popover
          open={helpOpen}
          onOpenChange={(open) => {
            setHelpOpen(open);
            dismissParameter();
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={helpLabel}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <CircleHelp aria-hidden="true" className="size-4" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            aria-label={helpLabel}
            align="start"
            collisionPadding={12}
            className="max-h-[min(26rem,var(--radix-popover-content-available-height))] w-[min(28rem,calc(100vw-1.5rem))] space-y-3 overflow-auto overscroll-contain text-sm"
          >
            <h3 className="font-semibold">{helpLabel}</h3>
            <p className="text-muted-foreground">
              {ru
                ? "В формуле можно использовать имена параметров, числа и знаки +, -, *, /. Скобки задают порядок действий. Умножение на 2 удваивает сумму, на 0.2 оставляет 20%, на 1.2 прибавляет 20%."
                : "Formulas use parameter names, numbers and the operators +, -, *, /. Use parentheses to group terms. Multiply by 2 to double an amount, by 0.2 to take 20%, or by 1.2 to add 20%."}
            </p>
            <ul className="space-y-3 divide-y divide-border">
              {[...parameters.values()].map((parameter) => (
                <li key={parameter.name} className="space-y-1 pb-3 last:pb-0">
                  <ParameterDetails parameter={parameter} ru={ru} />
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      </div>
      <div className="min-w-0" onPointerLeave={() => setHovered(undefined)}>
        <Popover
          open={Boolean(active)}
          onOpenChange={(open) => {
            if (!open) {
              dismissParameter();
            }
          }}
        >
          <PopoverAnchor asChild>
            <div
              ref={fieldArea}
              className="relative min-w-0 rounded-md border border-input bg-background focus-within:ring-2 focus-within:ring-ring data-[invalid]:border-destructive"
              data-invalid={props.error ? "" : undefined}
            >
              <div
                aria-hidden="true"
                dir="ltr"
                ref={mirror}
                className={cn(
                  textLayer,
                  "pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] text-foreground forced-colors:hidden",
                  props.disabled && "text-muted-foreground",
                )}
              >
                {text}
                {displayedValue.endsWith("\n") && "\u200b"}
              </div>
              <textarea
                id={id}
                name={props.name}
                ref={props.inputRef}
                dir="ltr"
                rows={props.rows ?? 3}
                required={props.required}
                disabled={props.disabled}
                placeholder={props.placeholder}
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                className={cn(
                  textLayer,
                  "relative block min-h-11 resize-y overflow-auto rounded-[inherit] border-0 bg-transparent text-transparent caret-foreground outline-none placeholder:text-muted-foreground selection:bg-primary/25 selection:text-transparent disabled:cursor-not-allowed forced-colors:text-foreground",
                )}
                aria-invalid={Boolean(props.error)}
                aria-describedby={
                  [props.error && `${id}-error`, active && `${id}-parameter`]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
                value={value}
                onChange={(event) => {
                  const next = event.currentTarget.value;
                  if (props.value === undefined) {
                    setDraft(next);
                  }
                  dismissParameter();
                  props.onValueChange?.(next);
                }}
                onFocus={(event) => inspectSelection(event.currentTarget)}
                onSelect={(event) => inspectSelection(event.currentTarget)}
                onBlur={(event) => {
                  setInspected(undefined);
                  props.onBlur?.(event);
                }}
                onScroll={(event) => {
                  syncScroll(event.currentTarget);
                  dismissParameter();
                }}
                onPointerMove={(event) => {
                  if (event.pointerType !== "touch" && !event.buttons) {
                    setHovered(pointerParameter(event.clientX, event.clientY));
                  }
                }}
                onClick={(event) => {
                  if (event.detail) {
                    setInspected(
                      pointerParameter(event.clientX, event.clientY),
                    );
                  }
                }}
              />
            </div>
          </PopoverAnchor>
          {active && (
            <PopoverContent
              id={`${id}-parameter`}
              role="tooltip"
              sideOffset={0}
              align="start"
              collisionPadding={8}
              onOpenAutoFocus={(event) => event.preventDefault()}
              onCloseAutoFocus={(event) => event.preventDefault()}
              onInteractOutside={(event) => {
                if (
                  event.target instanceof Node &&
                  fieldArea.current?.contains(event.target)
                ) {
                  event.preventDefault();
                }
              }}
              className="max-h-44 w-[var(--radix-popover-trigger-width)] space-y-1 overflow-auto p-3 text-xs"
            >
              <ParameterDetails parameter={active} ru={ru} />
            </PopoverContent>
          )}
        </Popover>
      </div>
      {props.error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {props.error}
        </p>
      )}
    </div>
  );
}
