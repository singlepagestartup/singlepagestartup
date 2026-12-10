import { RecordSheet } from "@sps/shared-frontend-components/singlepage/admin-v2/form/RecordSheet";
import type { IComponentProps } from "./interface";
import { Component as PaymentIntent } from "./payment-intent";
import { Component as Invoice } from "./invoice";
import { Component as Currency } from "./currency";
import { Component as Widget } from "./widget";
import { Component as Wallet } from "@sps/billing/models/wallet/frontend/component";
import { Component as Transaction } from "@sps/billing/models/transaction/frontend/component";

const modelOverview = {
  "payment-intent": PaymentIntent,
  invoice: Invoice,
  currency: Currency,
  widget: Widget,
};

export function Component({
  language,
  isServer,
  model,
  modelHrefs,
  walletId,
  transactionId,
  walletHref,
  transactionHref,
}: IComponentProps) {
  let content;

  switch (model) {
    case "wallet":
      content = (
        <>
          <Wallet
            language={language}
            isServer={false}
            variant="admin-v2-table"
            transactionHref={transactionHref}
            walletHref={walletHref}
          />
          {walletId && (
            <RecordSheet listHref={modelHrefs.wallet} title="View Wallet">
              <Wallet
                language={language}
                isServer={false}
                variant="admin-v2-details"
                walletId={walletId}
                walletListHref={modelHrefs.wallet}
                walletHref={walletHref}
                transactionHref={transactionHref}
              />
            </RecordSheet>
          )}
        </>
      );
      break;
    case "transaction":
      content = (
        <>
          <Transaction
            language={language}
            isServer={false}
            variant="admin-v2-table"
            transactionHref={transactionHref}
          />
          {transactionId && (
            <RecordSheet
              listHref={modelHrefs.transaction}
              title="View Transaction"
            >
              <Transaction
                language={language}
                isServer={false}
                variant="admin-v2-details"
                transactionId={transactionId}
                transactionListHref={modelHrefs.transaction}
              />
            </RecordSheet>
          )}
        </>
      );
      break;
    case undefined:
      content = (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <PaymentIntent
            language={language}
            isServer={isServer}
            variant="admin-v2-card"
            href={modelHrefs["payment-intent"]}
          />
          <Invoice
            language={language}
            isServer={isServer}
            variant="admin-v2-card"
            href={modelHrefs.invoice}
          />
          <Currency
            language={language}
            isServer={isServer}
            variant="admin-v2-card"
            href={modelHrefs.currency}
          />
          <Wallet
            language={language}
            isServer={isServer}
            variant="admin-v2-card"
            href={modelHrefs.wallet}
          />
          <Transaction
            language={language}
            isServer={isServer}
            variant="admin-v2-card"
            href={modelHrefs.transaction}
          />
          <Widget
            language={language}
            isServer={isServer}
            variant="admin-v2-card"
            href={modelHrefs.widget}
          />
        </div>
      );
      break;
    default: {
      const Model = modelOverview[model];
      content = (
        <Model
          language={language}
          isServer={isServer}
          variant="admin-v2-table"
        />
      );
    }
  }

  return (
    <main className="flex-1 overflow-auto bg-background p-6">
      <div className="mx-auto max-w-7xl space-y-4">{content}</div>
    </main>
  );
}
