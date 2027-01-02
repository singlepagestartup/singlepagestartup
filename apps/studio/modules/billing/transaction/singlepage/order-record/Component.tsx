import { variant, type IComponentProps } from "./interface";
import { ArrowRightLeft } from "lucide-react";
import { RecordDetails } from "../../../../shared/RecordDetails";
export function Component({ en, id, status, rows }: IComponentProps) {
  return (
    <div
      data-module="billing"
      data-model="transaction"
      data-variant={variant}
      data-ds-block="billing.transaction.order-record"
      data-id={id}
      className="min-w-0"
    >
      <RecordDetails
        label={en ? "Transaction" : "Транзакция"}
        icon={ArrowRightLeft}
        id={id}
        rows={rows}
        status={status}
      />
    </div>
  );
}
