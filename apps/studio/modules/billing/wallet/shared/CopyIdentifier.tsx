import { useState } from "react";
import { Check, Copy } from "lucide-react";
export function CopyIdentifier({
  id,
  language,
  transaction = false,
  address = false,
}: {
  id: string;
  language: "ru" | "en";
  transaction?: boolean;
  address?: boolean;
}) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const ru = language === "ru";
  const label = transaction
    ? ru
      ? "Скопировать ID транзакции"
      : "Copy transaction ID"
    : ru
      ? "Скопировать ID счёта"
      : "Copy account ID";
  return (
    <div className="grid min-w-0 max-w-full gap-1">
      <div
        className={
          address
            ? "flex min-w-0 items-center gap-1 text-xs text-muted-foreground sm:text-sm"
            : "flex w-fit max-w-full items-center gap-1 rounded-xl border border-foreground/15 bg-muted px-3 py-1 text-muted-foreground sm:gap-2"
        }
      >
        {address && (
          <span className="shrink-0">{ru ? "Адрес" : "Address"}</span>
        )}
        <code className="min-w-0 select-all [overflow-wrap:anywhere] font-mono text-xs text-foreground sm:text-sm">
          {id}
        </code>
        <button
          type="button"
          className="-me-2 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-foreground/5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          aria-label={label}
          title={label}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(id);
              setState("copied");
            } catch {
              setState("manual");
            }
          }}
        >
          {state === "copied" ? (
            <Check aria-hidden size={16} />
          ) : (
            <Copy aria-hidden size={16} />
          )}
        </button>
      </div>
      {state !== "idle" && (
        <span
          aria-live="polite"
          className={
            state === "manual" ? "text-xs text-muted-foreground" : "sr-only"
          }
        >
          {state === "manual"
            ? ru
              ? "Выделите и скопируйте ID вручную."
              : "Select the ID and copy it manually."
            : ru
              ? "ID скопирован"
              : "ID copied"}
        </span>
      )}
    </div>
  );
}
