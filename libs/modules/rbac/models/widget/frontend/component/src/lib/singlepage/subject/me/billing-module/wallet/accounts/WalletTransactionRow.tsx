import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { variant } from "./interface";

interface IWalletTransactionRowProps {
  id: string;
  href?: string;
  icon: LucideIcon;
  label: string;
  language: string;
  dateTime: string;
  dateOnly?: boolean;
  amount: ReactNode;
  detail?: ReactNode;
  action?: string;
}

export function WalletTransactionRow({
  id,
  href,
  icon: Icon,
  label,
  language,
  dateTime,
  dateOnly,
  amount,
  detail,
  action,
}: IWalletTransactionRowProps) {
  const content = (
    <>
      <span className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground sm:flex">
        <Icon aria-hidden className="size-4" />
      </span>
      <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-center gap-x-2 gap-y-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,0.9fr)] sm:gap-x-5">
        <strong className="min-w-0 break-words font-medium">{label}</strong>
        <time
          className="row-start-2 text-xs text-muted-foreground sm:col-start-2 sm:row-start-1 sm:text-sm"
          dateTime={dateTime}
        >
          {new Date(dateTime).toLocaleString(
            language,
            dateOnly
              ? { dateStyle: "medium" }
              : { dateStyle: "medium", timeStyle: "short" },
          )}
        </time>
        <span className="col-start-2 row-start-1 min-w-0 break-words text-right font-medium tabular-nums sm:col-start-3">
          {amount}
        </span>
        {detail && (
          <span className="col-span-2 row-start-3 min-w-0 break-words text-xs text-muted-foreground sm:row-start-2">
            {detail}
          </span>
        )}
        {action && (
          <span className="col-start-2 row-start-2 text-right text-xs font-medium group-hover:underline sm:col-start-3">
            {action}
          </span>
        )}
      </span>
      {href && (
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground sm:ml-2"
        />
      )}
    </>
  );
  const row =
    "flex min-w-0 items-center gap-2 rounded-xl px-2 py-4 text-sm sm:gap-3 sm:px-4";
  return (
    <li>
      {href ? (
        <Link
          href={href}
          prefetch={false}
          data-module="billing"
          data-model="transaction"
          data-id={id}
          data-variant={variant}
          className={
            row +
            " group transition-colors hover:bg-muted/60 active:bg-muted motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          }
        >
          {content}
        </Link>
      ) : (
        <div
          data-module="billing"
          data-model="transaction"
          data-id={id}
          data-variant={variant}
          className={row}
        >
          {content}
        </div>
      )}
    </li>
  );
}
