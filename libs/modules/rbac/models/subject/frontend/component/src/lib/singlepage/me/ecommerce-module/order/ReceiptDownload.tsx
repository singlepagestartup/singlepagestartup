"use client";

import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { useState } from "react";
import { downloadOrderArtifact } from "../../../ecommerce-module/order/create-default/customer-work/OrderResult";

export function ReceiptDownload({
  subjectId,
  orderId,
  receiptId,
  ru,
}: {
  subjectId: string;
  orderId: string;
  receiptId: string;
  ru: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  async function download() {
    setPending(true);
    setError(false);
    try {
      await downloadOrderArtifact(
        subjectId,
        orderId,
        receiptId,
        `receipt-${orderId}`,
      );
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <button
        type="button"
        onClick={download}
        disabled={pending}
        className={settingsFormStyles.secondary}
      >
        {ru ? "Скачать чек" : "Download receipt"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {ru ? "Чек недоступен." : "The receipt is unavailable."}
        </p>
      )}
    </>
  );
}
