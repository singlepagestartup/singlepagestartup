"use client";
import { Suspense } from "react";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { WalletRoute } from "./WalletRoute";
import { Skeleton } from "./Skeleton";
import type { IComponentPropsExtended } from "./interface";

export function Component({
  data,
  language = "en",
  billingModuleWalletId,
  billingModuleTransactionId,
}: IComponentPropsExtended) {
  return (
    <Subject
      language={language}
      variant="authentication-me-default"
      isServer={false}
      unauthenticatedRedirectHref={
        "/" + language + "/rbac/subject/authentication/email-and-password"
      }
    >
      {({ data: subject, authenticated }) =>
        subject && authenticated ? (
          <Suspense fallback={<Skeleton />}>
            <WalletRoute
              widgetId={data.id}
              subjectId={subject.id}
              language={language}
              walletId={billingModuleWalletId}
              transactionId={billingModuleTransactionId}
            />
          </Suspense>
        ) : null
      }
    </Subject>
  );
}
