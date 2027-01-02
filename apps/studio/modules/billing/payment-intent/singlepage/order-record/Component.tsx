import { variant, type IComponentProps } from "./interface";
import { CreditCard } from "lucide-react";
import { RecordDetails } from "../../../../shared/RecordDetails";
export function Component({ en, id, status, rows }: IComponentProps) {
  return (
    <div
      data-module="billing"
      data-model="payment-intent"
      data-variant={variant}
      data-ds-block="billing.payment-intent.order-record"
      data-id={id}
      className="min-w-0"
    >
      <RecordDetails
        label={en ? "Payment intent" : "Платёжное намерение"}
        icon={CreditCard}
        id={id}
        rows={rows}
        status={status}
      />
    </div>
  );
}
