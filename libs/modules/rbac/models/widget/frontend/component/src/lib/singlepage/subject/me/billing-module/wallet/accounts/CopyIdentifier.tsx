"use client";
import { copyToClipboard } from "@sps/shared-frontend-client-utils";
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

interface IProps {
  value: string;
  kind: "wallet" | "transaction";
  party?: "sender" | "recipient";
  language: string;
}

export function CopyIdentifier({ value, kind, party, language }: IProps) {
  const ru = language === "ru";
  const [copied, setCopied] = useState<"idle" | "copied" | "manual">("idle");
  useEffect(() => {
    if (copied !== "copied") return;
    const timeout = setTimeout(() => setCopied("idle"), 2000);
    return () => clearTimeout(timeout);
  }, [copied]);
  const label = {
    sender: ru ? "Скопировать ID счёта отправителя" : "Copy sender account ID",
    recipient: ru
      ? "Скопировать ID счёта получателя"
      : "Copy recipient account ID",
    wallet: ru ? "Скопировать ID счёта" : "Copy account ID",
    transaction: ru ? "Скопировать ID транзакции" : "Copy transaction ID",
  }[party ?? kind];
  const success =
    kind === "wallet"
      ? ru
        ? "ID счёта скопирован"
        : "Account ID copied"
      : ru
        ? "ID транзакции скопирован"
        : "Transaction ID copied";
  return (
    <div className="grid w-fit min-w-0 max-w-full gap-1">
      <div
        data-copied={copied === "copied"}
        className="flex min-w-0 items-center gap-1 rounded-xl sm:gap-2 border border-foreground/15 bg-muted px-3 py-1 text-muted-foreground transition-colors data-[copied=true]:border-primary data-[copied=true]:bg-primary/25 data-[copied=true]:text-foreground"
      >
        <code
          className={
            party
              ? "min-w-0 select-all break-words font-mono text-xs font-normal tracking-tight"
              : "min-w-0 select-all break-words font-mono text-xs tracking-tighter sm:text-sm sm:tracking-normal"
          }
        >
          {value}
        </code>
        <button
          type="button"
          className="-mr-1 inline-flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={label}
          title={label}
          onClick={async () => {
            setCopied((await copyToClipboard(value)) ? "copied" : "manual");
          }}
        >
          {copied === "copied" ? (
            <Check aria-hidden className="size-4" />
          ) : (
            <Copy aria-hidden className="size-4" />
          )}
        </button>
      </div>
      <span
        role="status"
        className={
          copied === "manual" ? "text-xs text-muted-foreground" : "sr-only"
        }
      >
        {copied === "manual"
          ? ru
            ? "Выделите ID и скопируйте вручную."
            : "Select and copy the ID manually."
          : copied === "copied"
            ? success
            : ""}
      </span>
    </div>
  );
}
