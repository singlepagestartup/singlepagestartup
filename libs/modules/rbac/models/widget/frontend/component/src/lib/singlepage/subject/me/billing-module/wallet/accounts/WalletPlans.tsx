"use client";
import { StoreRowsSkeleton } from "@sps/shared-frontend-components/singlepage/store-management-table/Skeleton";
import { memo, useState } from "react";
import { ArrowUpRight, CalendarPlus } from "lucide-react";
import { Button } from "@sps/shared-ui-shadcn/button";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  walletHref,
  type IAccountWallet,
  type ITransactionPlan,
  type IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { WalletTransfer } from "./WalletTransfer";
import { WalletTransactionRow } from "./WalletTransactionRow";

interface IPlansProps {
  language: string;
  subjectId: string;
  wallet: IAccountWallet;
  currencies: IWalletOverview["currencies"];
  offers: IWalletOverview["offers"];
}

interface IPlanRowProps {
  plan: ITransactionPlan;
  language: string;
  code: string;
}

const PlanRow = memo(function PlanRow({ plan, language, code }: IPlanRowProps) {
  const ru = language === "ru";
  if (!plan.transfer) return null;
  const { senderWalletId, recipientWalletId } = plan.transfer;
  const href = walletHref({
    language,
    walletId: senderWalletId,
    section: "transfer",
  });
  const params = new URLSearchParams({
    planId: plan.id,
    recipientWalletId,
    currencyId: plan.currencyId,
    amount: plan.remaining,
    purpose: plan.purpose,
  });
  return (
    <WalletTransactionRow
      id={plan.id}
      href={plan.remaining !== "0" ? href + "?" + params.toString() : undefined}
      icon={ArrowUpRight}
      label={plan.purpose}
      language={language}
      dateTime={plan.eventAt}
      dateOnly
      amount={formatCurrencyAmount(plan.remaining, language) + " " + code}
      detail={
        <>
          {ru ? "Получатель" : "Recipient"} ·{" "}
          <code className="select-all break-all">{recipientWalletId}</code>
        </>
      }
      action={
        plan.remaining !== "0"
          ? ru
            ? "Выполнить"
            : "Make transfer"
          : undefined
      }
    />
  );
});

export function WalletPlans({
  language,
  subjectId,
  wallet,
  currencies,
  offers,
}: IPlansProps) {
  const ru = language === "ru";
  const [creating, setCreating] = useState(false);
  const [offset, setOffset] = useState(0);
  const limit = 5;
  const plans = subjectApi.billingModuleTransactionFind({
    id: subjectId,
    params: { senderWalletId: wallet.id, state: "planned", limit, offset },
  });
  const title = ru ? "Плановые переводы" : "Planned transfers";
  const source = wallet.balances.find(
    (row) =>
      offers.some((o) => o.baseCurrencyId === row.currencyId) &&
      currencies.some((c) => c.id === row.currencyId),
  );
  const next = offset + limit < (plans.data?.count ?? 0);
  return (
    <section
      aria-label={title}
      className="grid min-w-0 gap-3 rounded-2xl border bg-card p-5 sm:p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{title}</h2>
        {source && (
          <Button
            type="button"
            variant={creating ? "outline" : "default"}
            className="gap-2 sm:w-auto"
            aria-expanded={creating}
            onClick={() => setCreating(!creating)}
          >
            {creating ? (
              ru ? (
                "Отмена"
              ) : (
                "Cancel"
              )
            ) : (
              <>
                <CalendarPlus aria-hidden className="size-4" />
                {ru ? "Запланировать перевод" : "Plan transfer"}
              </>
            )}
          </Button>
        )}
      </header>
      {(creating || !plans.data?.count) && !plans.isError && (
        <p className="text-sm text-muted-foreground">
          {source
            ? ru
              ? "Деньги спишутся только после вашего подтверждения."
              : "Money leaves your account only after you confirm the transfer."
            : ru
              ? "Для планирования нужен счёт с доступным тарифом на перевод."
              : "You need an account with an available transfer offer to plan a transfer."}
        </p>
      )}
      {creating && source && (
        <WalletTransfer
          subjectId={subjectId}
          language={language}
          wallet={wallet}
          currencyId={source.currencyId}
          currencies={currencies}
          offers={offers}
          onPlanned={() => {
            setOffset(0);
            setCreating(false);
          }}
        />
      )}
      {plans.isError ? (
        <p role="alert" className="text-sm">
          {ru ? "Не удалось загрузить планы." : "Could not load plans."}{" "}
          <Button
            type="button"
            variant="link"
            onClick={() => void plans.refetch()}
          >
            {ru ? "Повторить" : "Retry"}
          </Button>
        </p>
      ) : plans.isPending ? (
        <StoreRowsSkeleton language={language} />
      ) : (
        !!plans.data?.items.length && (
          <ul className="divide-y">
            {plans.data.items.map(
              (plan) =>
                "remaining" in plan && (
                  <PlanRow
                    key={plan.id}
                    plan={plan}
                    language={language}
                    code={
                      currencies.find((row) => row.id === plan.currencyId)
                        ?.code ?? plan.currencyId
                    }
                  />
                ),
            )}
          </ul>
        )
      )}
      {(offset > 0 || next) && (
        <div className="flex gap-2">
          {offset > 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setOffset(offset - limit)}
            >
              {ru ? "Назад" : "Previous"}
            </Button>
          )}
          {next && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setOffset(offset + limit)}
            >
              {ru ? "Далее" : "Next"}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
