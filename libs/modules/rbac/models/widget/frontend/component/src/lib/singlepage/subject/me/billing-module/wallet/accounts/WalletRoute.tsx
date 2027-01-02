"use client";
import { WalletHeading, WalletNavigation } from "./WalletHeader";
import { usePathname, useSearchParams } from "next/navigation";
import { Button } from "@sps/shared-ui-shadcn/button";
import { Component as Frames } from "@sps/rbac/relations/widgets-to-website-builder-module-widgets/frontend/component";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { type IWalletLocation } from "@sps/rbac/models/subject/sdk/model";
import { DepositLink } from "./DepositLink";
import { WalletDetail } from "./WalletDetail";
import { CreateWalletDialog, WalletList } from "./WalletList";
import { Skeleton } from "./Skeleton";

interface IProps extends IWalletLocation {
  subjectId: string;
  widgetId?: string;
}

export function WalletRoute(props: IProps) {
  const pathname = usePathname();
  const search = useSearchParams();
  const tail = pathname?.split("/").filter(Boolean).at(-1);
  const section = props.transactionId
    ? "transactions"
    : tail === "transactions" ||
        tail === "settings" ||
        (tail === "exchange" && !props.storeId) ||
        tail === "transfer"
      ? tail
      : undefined;
  const currencyId = search?.get("currencyId") || undefined;
  return (
    <Accounts
      key={JSON.stringify([
        props.subjectId,
        props.storeId,
        props.walletId,
        section,
        props.transactionId,
        currencyId,
        section === "transfer" && !props.storeId
          ? search?.toString()
          : undefined,
      ])}
      {...props}
      currencyId={currencyId}
      section={section}
    />
  );
}
function refused(error: unknown) {
  const status = (error as { status?: number } | null)?.status;
  return status === 401 || status === 403;
}

function Accounts({
  subjectId,
  widgetId,
  language,
  storeId,
  walletId,
  transactionId,
  section,
  currencyId,
}: IProps) {
  const ru = language === "ru";

  const overviewRead = subjectApi.billingModuleWalletFind({
    id: subjectId,
    enabled: !storeId,
  });
  const overview = refused(overviewRead.error) ? undefined : overviewRead.data;

  const personal = subjectApi.billingModuleWalletFindById({
    id: subjectId,
    billingModuleWalletId: walletId ?? "",
    enabled: Boolean(walletId && !storeId),
  });
  const company =
    subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletFindById({
      id: subjectId,
      ecommerceModuleStoreId: storeId ?? "",
      billingModuleWalletId: walletId ?? "",
      enabled: Boolean(walletId && storeId),
    });
  const active = walletId ? (storeId ? company : personal) : overviewRead;
  const denied = refused(active.error);
  const wallet = denied ? undefined : storeId ? company.data : personal.data;
  const settlement =
    storeId &&
    wallet &&
    company.data &&
    company.data.id === walletId &&
    company.data.storeId === storeId
      ? company.data
      : undefined;
  const heading = (
    <>
      <WalletHeading
        language={language}
        wallet={wallet}
        settlement={settlement}
      />
      {!storeId && !walletId && !section && overview && !active.isError && (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {overview.wallets.length > 0 && <DepositLink language={language} />}
          <CreateWalletDialog
            language={language}
            subjectId={subjectId}
            overview={overview}
            onRefresh={refresh}
          />
        </div>
      )}
    </>
  );
  const navigation =
    wallet && walletId ? (
      <WalletNavigation
        language={language}
        storeId={storeId}
        walletId={walletId}
        section={section}
      />
    ) : null;
  function refresh() {
    void active.refetch();
    if (!storeId && active !== overviewRead) void overviewRead.refetch();
  }
  function content() {
    if (denied || active.isError)
      return (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 text-sm"
        >
          {denied
            ? storeId
              ? ru
                ? "Доступ к счетам магазина запрещён."
                : "Access denied to the store accounts."
              : ru
                ? "Доступ к личным счетам запрещён."
                : "Access to personal accounts was denied."
            : ru
              ? "Не удалось загрузить счета."
              : "Could not load accounts."}
          <Button
            type="button"
            className="min-h-11 w-fit rounded-xl"
            variant="outline"
            onClick={refresh}
          >
            {ru ? "Повторить" : "Retry"}
          </Button>
        </div>
      );
    if (active.isPending || (overviewRead.isPending && !overview && !storeId))
      return <Skeleton />;
    if (!storeId && !walletId && !section && overview)
      return <WalletList language={language} overview={overview} />;
    if (!wallet || wallet.id !== walletId || wallet.storeId !== storeId)
      return (
        <p role="alert">
          {ru ? "Счёт недоступен." : "This wallet is unavailable."}
        </p>
      );
    return (
      <WalletDetail
        language={language}
        storeId={storeId}
        subjectId={subjectId}
        wallet={wallet}
        settlement={settlement}
        overview={storeId ? undefined : overview}
        overviewPending={overviewRead.isPending}
        onRefresh={refresh}
        section={section}
        transactionId={transactionId}
        currencyId={currencyId}
      />
    );
  }
  if (storeId) {
    return (
      <div className="grid min-w-0 gap-4">
        {settlement && (
          <header className="min-w-0 rounded-2xl border bg-card px-5 pt-4 sm:px-6">
            {heading}
            <div className="mt-3 border-t">{navigation}</div>
          </header>
        )}
        {content()}
      </div>
    );
  }
  if (!widgetId) return null;
  return (
    <Frames
      language={language}
      isServer={false}
      variant="find"
      apiProps={{
        params: {
          filters: {
            and: [{ column: "widgetId", method: "eq", value: widgetId }],
          },
        },
      }}
    >
      {({ data: frames }) =>
        frames?.length === 1 ? (
          <Frames
            isServer={false}
            variant="default"
            language={language}
            dataSource="props"
            data={frames[0]}
            slots={{ walletAccounts: { heading, navigation } }}
          >
            {content()}
          </Frames>
        ) : (
          <p role="status">
            {ru
              ? "Раздел счетов недоступен."
              : "The accounts section is unavailable."}
          </p>
        )
      }
    </Frames>
  );
}
