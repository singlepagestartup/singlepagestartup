import { variant, type IComponentProps } from "./interface";
import { ReceiptText } from "lucide-react";
import { RecordDetails } from "../../../../shared/RecordDetails";
export function Component({ en, id, status, rows }: IComponentProps) {
  return (
    <div
      data-module="file-storage"
      data-model="file"
      data-variant={variant}
      data-ds-block="file-storage.file.order-record"
      data-id={id}
      className="min-w-0"
    >
      <RecordDetails
        label={en ? "Receipt" : "Чек"}
        icon={ReceiptText}
        id={id}
        rows={rows}
        status={status}
      />
    </div>
  );
}
