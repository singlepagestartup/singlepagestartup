"use client";
import { api, Provider } from "@sps/billing/models/wallet/sdk/client";
import {
  insertSchema,
  variants,
  route,
} from "@sps/billing/models/wallet/sdk/model";
import { Component as Wallet } from "@sps/billing/models/wallet/frontend/component";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  const id = props.data?.id;
  return (
    <SchemaForm
      data={props.data}
      language={props.language}
      module="billing"
      name="wallet"
      type="model"
      api={api}
      Provider={Provider}
      schema={insertSchema}
      variants={variants}
      invalidateOnSave={[route]}
      formSections={
        id
          ? [
              {
                id: "details-history",
                title: "History",
                content: (
                  <Wallet
                    variant="admin-v2-details"
                    isServer={false}
                    language={props.language}
                    walletId={id}
                    walletHref={props.walletHref}
                    transactionHref={props.transactionHref}
                  />
                ),
              },
            ]
          : undefined
      }
    />
  );
}
