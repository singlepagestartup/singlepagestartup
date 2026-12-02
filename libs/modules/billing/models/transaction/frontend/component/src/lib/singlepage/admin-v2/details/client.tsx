"use client";

import { api as currencyApi } from "@sps/billing/models/currency/sdk/client";
import { useAdminRecords } from "@sps/billing/models/transaction/sdk/client";
import { useAdminRecords as useTransactionsToWallets } from "@sps/billing/relations/transactions-to-wallets/sdk/client";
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
  const wallets = useTransactionsToWallets({
    params: {
      limit: 1,
      filters: {
        and: [
          { column: "transactionId", method: "eq", value: props.transactionId },
        ],
      },
    },
    reactQueryOptions: { enabled: Boolean(transaction) },
  });

  return (
    <ChildComponent
      variant={props.variant}
      language={props.language}
      isServer={false}
      transactionId={props.transactionId}
      transaction={transaction}
      currencyCode={
        currency.isSuccess ? currency.data?.slug.toUpperCase() : undefined
      }
      transactionsToWallets={wallets.isSuccess ? wallets.data?.[0] : undefined}
      status={records.status}
      walletsStatus={wallets.status}
    />
  );
}
