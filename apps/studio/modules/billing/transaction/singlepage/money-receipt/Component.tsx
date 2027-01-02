import { variant, type IComponentProps } from "./interface";
import { CopyIdentifier } from "../../../wallet/shared/CopyIdentifier";
export function Component({ receipt, language }: IComponentProps) {
  const en = language === "en";
  return (
    <div
      data-module="billing"
      data-model="transaction"
      data-variant={variant}
      data-ds-block="billing.transaction.money-receipt"
      data-id={receipt.id}
    >
      <div className="mt-4">
        <CopyIdentifier
          id={receipt.id}
          key={receipt.id}
          language={language}
          transaction
        />
      </div>
      <dl className="mt-4 divide-y divide-border text-sm">
        {[
          [en ? "Bank" : "Исполнитель", receipt.bank],
          [en ? "Debited" : "Списано", receipt.debit],
          [en ? "Credited" : "Поступило", receipt.credit],
          [en ? "Fee" : "Комиссия", receipt.fee],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 py-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-end font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
