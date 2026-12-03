"use client";

import { api as currencyApi } from "@sps/billing/models/currency/sdk/client";
import { useAdminRecords } from "@sps/billing/models/transaction/sdk/client";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  const records = useAdminRecords({
    params: {
      limit: 1,
      filters: {
        and: [{ column: "id", method: "eq", value: props.transactionId }],
      },
    },
  });
  const transaction = records.isSuccess ? records.data?.[0] : undefined;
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
      status={records.status}
    />
  );
}
