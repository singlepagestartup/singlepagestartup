"use client";

import { Select } from "@sps/ui-adapter";
import { useRef, useState } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type { readCustomerWorkRatePrompt } from "@sps/rbac/models/subject/sdk/model";
import { OrderMessageKeyboard } from "./OrderMessageKeyboard";

interface IProps {
  subjectId: string;
  storeId: string;
  taskId: string;
  messageId: string;
  priceKey: string;
  maximum?: string;
  canApprove: boolean;
  wallets?: { id: string; title: string }[];
  button: NonNullable<ReturnType<typeof readCustomerWorkRatePrompt>>["button"];
  language: string;
}

export function OrderWorkRateButton(props: IProps) {
  const ru = props.language === "ru";
  const mutation = api.changeCustomerWork();
  const operationKey = useRef<string | undefined>(undefined);
  const inFlight = useRef(false);
  const [selected, setSelected] = useState("");
  const wallet =
    props.wallets?.length === 1
      ? props.wallets[0]
      : props.wallets?.find(({ id }) => id === selected);
  const needsWallet = props.wallets !== undefined && !wallet;
  const [approved, setApproved] = useState(false);
  const [failed, setFailed] = useState(false);

  async function approve() {
    if (!props.canApprove || needsWallet || approved || inFlight.current)
      return;
    inFlight.current = true;
    operationKey.current ??= crypto.randomUUID();
    setFailed(false);
    try {
      await mutation.mutateAsync({
        id: props.subjectId,
        data: {
          operation: "approve-budget",
          storeId: props.storeId,
          taskId: props.taskId,
          messageId: props.messageId,
          operationKey: operationKey.current,
          priceKey: props.priceKey,
          maximum: props.maximum,
          ...(wallet && { walletId: wallet.id }),
        },
      });
      setApproved(true);
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
    }
  }

  return (
    <div className="space-y-2">
      {props.wallets && props.wallets.length > 1 && (
        <label className="grid gap-1 text-sm">
          {ru ? "Кошелёк для оплаты в USD" : "USD payment wallet"}
          <Select
            ui="shadcn"
            aria-label={ru ? "Кошелёк для оплаты в USD" : "USD payment wallet"}
            className="min-h-10 rounded-md bg-background"
            value={wallet?.id ?? ""}
            disabled={approved || mutation.isPending}
            placeholder={ru ? "Выберите кошелёк" : "Choose a wallet"}
            options={props.wallets.map(({ id, title }) => ({
              value: id,
              label: title,
            }))}
            onValueChange={(id) => {
              setSelected(id);
              operationKey.current = undefined;
              setFailed(false);
            }}
          />
        </label>
      )}
      {props.wallets?.length === 1 && (
        <p className="text-sm">
          {ru ? "Кошелёк для оплаты в USD" : "USD payment wallet"} ·{" "}
          {wallet?.title}
        </p>
      )}
      {props.wallets?.length === 0 && (
        <p className="text-sm">
          {ru
            ? "Для оплаты нужен кошелёк в USD."
            : "A USD wallet is required for payment."}
        </p>
      )}
      {props.wallets && (
        <a
          className="text-sm underline"
          href={`/${props.language}/rbac/subjects/wallets`}
        >
          {ru
            ? "Кошельки и обмен RUB на USD"
            : "Wallets and RUB to USD exchange"}
        </a>
      )}
      <OrderMessageKeyboard
        rows={[[props.button]]}
        disabled={
          !props.canApprove || needsWallet || mutation.isPending || approved
        }
        error={
          failed
            ? ru
              ? "Не удалось подтвердить тариф."
              : "Could not approve the rate."
            : undefined
        }
        onSelect={() => void approve()}
      />
    </div>
  );
}
