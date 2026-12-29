"use client";

import { useState } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { Button } from "@sps/shared-ui-shadcn/button";

interface IWalletRenewalProps {
  enabled: boolean;
  scheduled?: boolean;
  subjectId: string;
  orderId: string;
  language: string;
}

export function WalletRenewal({
  enabled,
  scheduled,
  subjectId,
  orderId,
  language,
}: IWalletRenewalProps) {
  const ru = language === "ru";
  const [pending, setPending] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [failed, setFailed] = useState(false);

  async function stopRenewal() {
    setPending(true);
    setFailed(false);
    try {
      await api.ecommerceModuleOrderFindByIdSubscriptionRenewalCancel({
        id: subjectId,
        ecommerceModuleOrderId: orderId,
      });
      setStopped(true);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  if (stopped) {
    return (
      <p className="mt-4 text-sm" role="status">
        {ru
          ? "Автопродление отключено. Подписка действует до конца оплаченного периода."
          : "Automatic renewal is off. Your subscription stays active through the paid period."}
      </p>
    );
  }
  if (!enabled) {
    return null;
  }
  return (
    <div className="mt-4 grid justify-items-start gap-2">
      {scheduled && (
        <p className="text-sm">
          {ru
            ? "На следующий период запланировано автоматическое списание с кошелька."
            : "Automatic wallet payment is scheduled for the next period."}
        </p>
      )}
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() => void stopRenewal()}
      >
        {pending
          ? ru
            ? "Отключаем автопродление…"
            : "Turning off automatic renewal…"
          : ru
            ? "Отключить автопродление"
            : "Turn off automatic renewal"}
      </Button>
      {failed && (
        <p className="text-sm text-destructive" role="alert">
          {ru
            ? "Не удалось отключить автопродление. Попробуйте ещё раз."
            : "Could not turn off automatic renewal. Try again."}
        </p>
      )}
    </div>
  );
}
