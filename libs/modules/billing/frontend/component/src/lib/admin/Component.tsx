"use client";

import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/panel/Component";
import { Component as Widget } from "./widget/Component";
import { Component as PaymentIntent } from "./payment-intent/Component";
import { Component as Invoice } from "./invoice/Component";
import { Component as Currency } from "./currency/Component";
import { AdminV2Transaction } from "@sps/billing/models/transaction/frontend/component";
import { AdminV2Wallet } from "@sps/billing/models/wallet/frontend/component";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";

function Wallets({ language }: Pick<IComponentProps, "language">) {
  return (
    <AdminV2Wallet
      language={language}
      isServer={false}
      variant="admin-v2-table"
      url={`/${language}${ADMIN_BASE_PATH}/billing/wallet`}
    />
  );
}

function Transactions({ language }: Pick<IComponentProps, "language">) {
  return (
    <AdminV2Transaction
      language={language}
      isServer={false}
      variant="admin-v2-table"
      url={`/${language}${ADMIN_BASE_PATH}/billing/transaction`}
    />
  );
}

export function Component(props: IComponentProps) {
  const models = [
    { name: "wallet", Comp: Wallets },
    { name: "transaction", Comp: Transactions },
    {
      name: "widget",
      Comp: Widget,
    },
    {
      name: "payment-intent",
      Comp: PaymentIntent,
    },
    {
      name: "invoice",
      Comp: Invoice,
    },
    {
      name: "currency",
      Comp: Currency,
    },
  ];

  return (
    <ParentComponent
      language={props.language}
      isServer={props.isServer}
      models={models}
      name="admin-panel"
      module="billing"
    />
  );
}
