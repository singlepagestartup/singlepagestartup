import { variant, type IComponentProps } from "./interface";
import {
  WorkspaceNotice,
  workspaceTable,
} from "../../../../shared/record-table";
import { ArrowLeftRight, ChevronRight } from "lucide-react";
import { Component as SharedIcon } from "../../../../shared/icon";
export function Component({
  records,
  language,
  exchange,
  onOpen,
  description,
  action,
}: IComponentProps) {
  const en = language === "en";
  return (
    <div
      data-module="billing"
      data-model="transaction"
      data-variant={variant}
      data-ds-block="billing.transaction.money-list"
      className="min-w-0"
    >
      {records?.length ? (
        <div className={workspaceTable.card}>
          <div
            aria-hidden
            className={
              workspaceTable.header + " flex justify-between gap-3 px-5 py-3"
            }
          >
            <span>{en ? "Transaction" : "Операция"}</span>
            <span className="pe-7">{en ? "Amount" : "Сумма"}</span>
          </div>
          <ul className="divide-y divide-border">
            {records.map((item) => (
              <li
                key={item.id}
                data-module="billing"
                data-model="transaction"
                data-id={item.id}
                data-variant={variant}
              >
                <button
                  type="button"
                  className={
                    workspaceTable.row + " flex items-center gap-3 px-5"
                  }
                  onClick={(event) => onOpen(item.id, event.currentTarget)}
                >
                  <span className={workspaceTable.icon + " hidden sm:grid"}>
                    <SharedIcon variant="phosphor" name={item.icon} size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block text-sm font-medium">
                      {item.name}
                    </strong>
                    <span className="block text-xs text-muted-foreground">
                      {item.detail}
                    </span>
                  </span>
                  <span className="max-w-1/2 text-end text-sm font-semibold tabular-nums">
                    {item.icon === "arrow-down" ? item.credit : item.debit}
                    {item.icon === "currency-circle-dollar" && (
                      <span className="block text-xs font-medium text-muted-foreground">
                        {item.credit}
                      </span>
                    )}
                  </span>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <WorkspaceNotice
          icon={ArrowLeftRight}
          description={description}
          action={action}
          title={
            exchange
              ? en
                ? "No exchanges yet."
                : "Обменов пока нет."
              : en
                ? "No transactions yet."
                : "Операций пока нет."
          }
        />
      )}
    </div>
  );
}
