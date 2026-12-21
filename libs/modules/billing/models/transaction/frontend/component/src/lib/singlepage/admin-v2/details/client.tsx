"use client";

import { api as currencyApi } from "@sps/billing/models/currency/sdk/client";
import { api } from "@sps/billing/models/transaction/sdk/client";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  const record = api.findByIdReceipt({ id: props.transactionId });
  const transaction = record.isSuccess ? record.data : undefined;
  const currency = currencyApi.findById({ id: transaction?.currencyId ?? "" });

  return (
    <ChildComponent
      variant={props.variant}
      language={props.language}
      isServer={false}
      transactionId={props.transactionId}
      transactionListHref={props.transactionListHref}
      data={transaction}
      currency={currency.isSuccess ? currency.data : undefined}
      status={record.status}
    />
  );
}
