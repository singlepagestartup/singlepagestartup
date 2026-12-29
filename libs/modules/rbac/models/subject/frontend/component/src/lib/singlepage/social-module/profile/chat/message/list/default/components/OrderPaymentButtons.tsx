"use client";

import { useEffect, useRef } from "react";
import { WalletCheckout } from "../../../../../../../ecommerce-module/order/checkout-default/WalletCheckout";
import { Button } from "@sps/shared-ui-shadcn";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type { ICustomerWorkView } from "@sps/rbac/models/subject/sdk/model";
import {
  OrderMessageKeyboard,
  type OrderMessageKeyboardRows,
} from "./OrderMessageKeyboard";

interface IProps {
  subjectId: string;
  work: ICustomerWorkView;
  language: string;
}
function useCheckout(props: IProps) {
  const begin = api.beginCustomerCheckout();
  const answer = api.answerCustomerCheckout();
  async function send(button?: { messageId: string; value: string }) {
    const scope = {
      taskId: props.work.taskId,
      storeId: props.work.storeId,
      operationKey: crypto.randomUUID(),
    };
    const result = button
      ? await answer.mutateAsync({
          id: props.subjectId,
          data: { ...scope, ...button },
        })
      : await begin.mutateAsync({ id: props.subjectId, data: scope });
    if (result.checkoutUrl) window.location.assign(result.checkoutUrl);
  }
  return {
    send,
    isPending: begin.isPending || answer.isPending,
    error: begin.error ?? answer.error,
  };
}
export function StartOrderPayment(props: IProps) {
  const { send, error, isPending } = useCheckout(props);
  const attempted = useRef("");
  const key = props.work.taskId;
  useEffect(() => {
    if (attempted.current === key) return;
    attempted.current = key;
    void send().catch(() => {});
  }, [key, send]);
  if (!error) return null;
  return (
    <div role="alert" className="flex items-center gap-2 text-sm">
      {props.language === "ru"
        ? "Не удалось загрузить способы оплаты."
        : "Could not load payment methods."}
      <Button
        type="button"
        variant="outline"
        disabled={isPending}
        onClick={() => void send().catch(() => {})}
      >
        {props.language === "ru" ? "Повторить" : "Retry"}
      </Button>
    </div>
  );
}

export function OrderPaymentButtons(
  props: IProps & {
    messageId: string;
    rows: OrderMessageKeyboardRows;
  },
) {
  const { send, error, isPending } = useCheckout(props);
  const { orderId, workflow } = props.work;
  return (
    <div className="grid min-w-0 gap-2">
      {orderId &&
        workflow?.checkoutCurrencyId &&
        workflow.checkoutPromptId === props.messageId && (
          <WalletCheckout
            key={props.messageId}
            subjectId={props.subjectId}
            orderId={orderId}
            currencyId={workflow.checkoutCurrencyId}
            checkoutVersion={props.messageId}
            language={props.language}
            disabled={isPending}
          />
        )}
      <OrderMessageKeyboard
        rows={props.rows}
        disabled={isPending}
        error={error?.message}
        onSelect={(value) =>
          void send({
            messageId: props.messageId,
            value,
          }).catch(() => {})
        }
      />
    </div>
  );
}
