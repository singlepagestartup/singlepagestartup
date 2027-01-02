import { variant, type IComponentProps } from "./interface";
import { FileText } from "lucide-react";
import { RecordDetails } from "../../../../shared/RecordDetails";
export function Component({ en, id, status, rows }: IComponentProps) {
  return (
    <div
      data-module="billing"
      data-model="invoice"
      data-variant={variant}
      data-ds-block="billing.invoice.order-record"
      data-id={id}
      className="min-w-0"
    >
      <RecordDetails
        label={en ? "Invoice" : "Счёт"}
        icon={FileText}
        id={id}
        rows={rows}
        status={status}
      />
    </div>
  );
}
