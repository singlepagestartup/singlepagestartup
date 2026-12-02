import { IComponentProps } from "./interface";
import {
  getAdminRoutePath,
  isAdminRoute,
} from "@sps/shared-frontend-client-utils";
import { Component as PaymentIntent } from "./payment-intent";
import { Component as Invoice } from "./invoice";
import { Component as Currency } from "./currency";
import { Component as Widget } from "./widget";
import { AdminV2Wallet } from "@sps/billing/models/wallet/frontend/component";
import { AdminV2Transaction } from "@sps/billing/models/transaction/frontend/component";

export function Component(props: IComponentProps) {
  const isCurrentModule = isAdminRoute(props.url, "billing");
  const adminPath = getAdminRoutePath(props.url);
  const isOverviewRoute = adminPath === "/billing";
  const walletId = adminPath.match(/^\/billing\/wallet\/([^/]+)$/)?.[1];
  const transactionId = adminPath.match(
    /^\/billing\/transaction\/([^/]+)$/,
  )?.[1];

  if (!isCurrentModule) {
    return null;
  }

  return (
    <main className="flex-1 overflow-auto bg-background p-6">
      <div className="mx-auto max-w-7xl space-y-4">
        {isOverviewRoute ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <PaymentIntent
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Invoice
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Currency
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <AdminV2Wallet
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <AdminV2Transaction
              language={props.language}
              isServer={props.isServer}
              variant="admin-v2-card"
            />
            <Widget
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
          </div>
        ) : null}

        <PaymentIntent
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Invoice
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Currency
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <AdminV2Wallet
          language={props.language}
          variant="admin-v2-table"
          isServer={false}
          url={props.url}
        />
        {walletId && (
          <AdminV2Wallet
            key={walletId}
            language={props.language}
            variant="admin-v2-details"
            isServer={false}
            walletId={walletId}
          />
        )}
        <AdminV2Transaction
          language={props.language}
          isServer={false}
          variant="admin-v2-table"
          url={props.url}
        />
        {transactionId && (
          <AdminV2Transaction
            key={transactionId}
            language={props.language}
            isServer={false}
            variant="admin-v2-details"
            transactionId={transactionId}
          />
        )}
        <Widget
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
      </div>
    </main>
  );
}
