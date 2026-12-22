"use client";

import { Component as Transaction } from "@sps/billing/models/transaction/frontend/component";
import type { IComponentProps } from "../interface";

export function Component({
  language,
  transactionHref,
}: Pick<IComponentProps, "language" | "transactionHref">) {
  return (
    <Transaction
      language={language}
      isServer={false}
      variant="admin-v2-table"
      transactionHref={transactionHref}
    />
  );
}
