"use client";

import { Suspense } from "react";
import { StoreSection, type IStoreSectionContentProps } from "../StoreSection";
import { StoreSectionStatus } from "../StoreSectionStatus";
import { WalletRoute } from "../../../billing-module/wallet/accounts/WalletRoute";
import { Skeleton } from "../../../billing-module/wallet/accounts/Skeleton";
import { StoreAccounts } from "./StoreAccounts";

interface IProps extends IStoreSectionContentProps {
  billingModuleWalletId?: string;
  billingModuleTransactionId?: string;
}

export function ClientComponent({
  widgetId,
  ecommerceModuleStore,
  language,
  billingModuleWalletId,
  billingModuleTransactionId,
}: IProps) {
  const storeId = ecommerceModuleStore.id;
  return (
    <StoreSection
      widgetId={widgetId}
      ecommerceModuleStore={ecommerceModuleStore}
      language={language}
      section="wallets"
      waitForStoreAccess={false}
      skeleton={billingModuleWalletId ? <Skeleton /> : undefined}
    >
      {(session) =>
        !session.subjectId ? (
          <StoreSectionStatus
            language={language}
            session={session}
            deniedMessage={
              language === "ru"
                ? "Войдите, чтобы открыть счета компании."
                : "Sign in to open company accounts."
            }
          />
        ) : billingModuleWalletId ? (
          <Suspense fallback={<Skeleton />}>
            <WalletRoute
              subjectId={session.subjectId}
              language={language}
              storeId={storeId}
              walletId={billingModuleWalletId}
              transactionId={billingModuleTransactionId}
            />
          </Suspense>
        ) : (
          <StoreAccounts
            key={session.subjectId + ":" + storeId}
            subjectId={session.subjectId}
            storeId={storeId}
            language={language}
          />
        )
      }
    </StoreSection>
  );
}
