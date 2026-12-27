"use client";

import { useCallback, type ComponentProps } from "react";
import { AdminV2Wallet } from "@sps/billing/models/wallet/frontend/component";
import {
  route as walletRoute,
  populateRoute as walletPopulateRoute,
} from "@sps/billing/models/wallet/sdk/model";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import {
  api as subjectApi,
  queryClient,
} from "@sps/rbac/models/subject/sdk/client";
import { AccountPolicy } from "@sps/rbac/models/widget/frontend/component/src/lib/singlepage/subject/me/billing-module/wallet/accounts/AccountPolicy";
import { SubjectWallets } from "@sps/rbac/relations/subjects-to-billing-module-wallets/frontend/component";
import { route as ownershipRoute } from "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/model";
import { invalidateRouteQueries } from "@sps/shared-frontend-client-api";

interface IWalletAccountFormProps {
  subjectId: string;
  language: string;
  walletId?: string;
}

function WalletAccountForm({
  subjectId,
  walletId,
  language,
}: IWalletAccountFormProps) {
  const accounts = subjectApi.wallets({ id: subjectId });
  const refresh = useCallback(() => {
    void invalidateRouteQueries(queryClient, ownershipRoute);
    void invalidateRouteQueries(queryClient, walletPopulateRoute);
    void invalidateRouteQueries(queryClient, walletRoute);
  }, []);

  if (accounts.isError) {
    return <p role="alert">Couldn’t load wallet settings.</p>;
  }
  if (!accounts.data) {
    return <p role="status">Loading wallet settings…</p>;
  }
  const wallet = accounts.data.wallets.find(
    (account) => account.id === walletId,
  );
  if (walletId && !wallet) {
    return null;
  }
  return (
    <AccountPolicy
      key={JSON.stringify([
        subjectId,
        wallet?.id,
        wallet?.actions,
        wallet?.bank?.assignmentId,
        wallet?.mode,
        wallet?.allowedCurrencyIds,
      ])}
      variant="admin-v2-form"
      subjectId={subjectId}
      language={language}
      wallet={wallet}
      currencies={accounts.data.currencies}
      servicingBanks={accounts.data.servicingBanks ?? []}
      allowAdditionalAccount={false}
      onSuccess={refresh}
    />
  );
}

interface IWalletsProps extends Pick<
  ComponentProps<typeof SubjectWallets>,
  "leftModelAdminForm" | "leftModelAdminFormLabel" | "language" | "subjectId"
> {}

function WalletTable({
  language,
  subjectId,
  canManage,
  ...leftNavigation
}: IWalletsProps & { canManage: boolean }) {
  const createWallet = useCallback(
    () => (
      <div className="p-6">
        <WalletAccountForm subjectId={subjectId} language={language} />
      </div>
    ),
    [language, subjectId],
  );
  const openWallet = useCallback<
    NonNullable<ComponentProps<typeof SubjectWallets>["rightModelAdminForm"]>
  >(
    ({ data }) =>
      data && (
        <div className="grid gap-6 p-6">
          {canManage && (
            <WalletAccountForm
              subjectId={subjectId}
              walletId={data.billingModuleWalletId}
              language={language}
            />
          )}
          <AdminV2Wallet
            language={language}
            isServer={false}
            variant="admin-v2-details"
            walletId={data.billingModuleWalletId}
          />
        </div>
      ),
    [canManage, language, subjectId],
  );

  return (
    <SubjectWallets
      language={language}
      subjectId={subjectId}
      adminForm={canManage ? createWallet : undefined}
      {...leftNavigation}
      rightModelAdminFormLabel="Wallet"
      rightModelAdminForm={openWallet}
    />
  );
}

export function Wallets(props: IWalletsProps) {
  return (
    <Subject
      language={props.language}
      isServer={false}
      variant="authentication-me-default"
      fallback={<WalletTable {...props} canManage={false} />}
    >
      {({ data, authenticated }) => (
        <WalletTable
          {...props}
          canManage={authenticated && data?.id === props.subjectId}
        />
      )}
    </Subject>
  );
}
