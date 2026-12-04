import { Select } from "@sps/ui-adapter";
import { customerStageFunding } from "@sps/crm/models/funnel/sdk/model";
import type {
  IFunnelStage,
  IWorkFunding,
} from "@sps/crm/models/funnel/sdk/model";
import type { ICrmWorkspaceOptions } from "@sps/rbac/models/subject/sdk/model";
import { TextField } from "../../../../../subject-me-crm-module-store-workspace/Fields";

interface IStageFundingProps {
  stage: IFunnelStage;
  individualService: boolean;
  language: string;
  legacyFunding?: IWorkFunding;
  taskMaximum?: string;
  onTaskMaximumChange?: (value: string) => void;
  options: ICrmWorkspaceOptions;
  onChange: (patch: Partial<IFunnelStage>) => void;
}

export function StageFunding({
  stage,
  individualService,
  language,
  legacyFunding,
  taskMaximum,
  onTaskMaximumChange,
  options,
  onChange,
}: IStageFundingProps) {
  const usd = options.currencies.find(
    (item) => item.slug?.toLowerCase() === "usd",
  );
  const funding = customerStageFunding(stage, usd?.id ?? "");

  function update(patch: Partial<typeof funding>) {
    onChange({
      workFunding: {
        ...funding,
        ...patch,
        currencyId:
          needsUsdLimit && patch.maxRunAmount === undefined
            ? funding.currencyId
            : (usd?.id ?? ""),
      },
    });
  }

  const ru = language === "ru";
  const storeFunded = stage.workFunding
    ? stage.workFunding.payer !== "customer"
    : legacyFunding?.payer === "store-owner";
  const stageBudget =
    storeFunded && stage.workFunding?.currencyId === usd?.id
      ? stage.workFunding
      : undefined;
  const inherited =
    legacyFunding?.payer === "store-owner" &&
    legacyFunding.currencyId === usd?.id
      ? legacyFunding
      : undefined;
  const total = taskMaximum ?? inherited?.maxTaskAmount ?? "";
  const selectedOwner =
    stage.workFunding?.payerSubjectId ??
    (options.payers.length === 1 ? options.payers[0].id : "");
  const perRun =
    stageBudget?.maxRunAmount ??
    (!stage.workFunding ? inherited?.maxRunAmount : undefined) ??
    "";
  const stageMaximum = stageBudget?.maxStageAmount ?? "";
  function updateStore(
    patch: Partial<NonNullable<IFunnelStage["workFunding"]>>,
    nextTotal = total,
  ) {
    onTaskMaximumChange?.(nextTotal);
    onChange({
      workFunding: {
        payerSubjectId: selectedOwner,
        currencyId: usd?.id ?? "",
        ...(perRun && { maxRunAmount: perRun }),
        ...(stageMaximum && { maxStageAmount: stageMaximum }),
        ...patch,
      },
    });
  }
  const needsUsdLimit =
    funding.maxRunAmount !== undefined &&
    stage.workFunding?.currencyId !== usd?.id;
  const previousStageRate =
    individualService &&
    !funding.orderFormula &&
    Boolean(Number(funding.multiplier));
  return (
    <div className="grid gap-3">
      {!storeFunded && funding.maxRunAmount !== undefined && (
        <TextField
          label={ru ? "Лимит одного запуска в USD" : "Maximum USD per run"}
          value={needsUsdLimit ? "" : funding.maxRunAmount}
          onChange={(maxRunAmount) => update({ maxRunAmount })}
        />
      )}
      {!stage.resultPricing &&
        (individualService || options.payers.length > 0 || storeFunded) && (
          <label className="grid gap-2 text-sm font-medium">
            {ru ? "Как рассчитывать стоимость работы" : "Work pricing"}
            <Select
              ui="shadcn"
              aria-label={
                ru ? "Как рассчитывать стоимость работы" : "Work pricing"
              }
              value={
                storeFunded
                  ? "store"
                  : funding.orderFormula
                    ? "formula"
                    : !individualService
                      ? "customer"
                      : previousStageRate
                        ? "previous"
                        : "included"
              }
              onValueChange={(value) =>
                value === "store"
                  ? updateStore({})
                  : update(
                      value === "formula"
                        ? { orderFormula: true, multiplier: undefined }
                        : { orderFormula: undefined, multiplier: "0" },
                    )
              }
              options={[
                ...(individualService || funding.orderFormula
                  ? [
                      {
                        value: "formula",
                        label: ru
                          ? "По формуле предложения"
                          : "Offer pricing formula",
                      },
                    ]
                  : []),
                individualService
                  ? {
                      value: "included",
                      label: ru
                        ? "Без доплаты за работу"
                        : "No separate work charge",
                    }
                  : {
                      value: "customer",
                      label: ru ? "По ставке для клиента" : "Customer rate",
                    },
                ...(options.payers.length || storeFunded
                  ? [
                      {
                        value: "store",
                        label: ru ? "За счёт магазина" : "Funded by the store",
                        disabled: !usd || !options.payers.length,
                      },
                    ]
                  : []),
                ...(previousStageRate
                  ? [
                      {
                        value: "previous",
                        label: ru
                          ? "Ранее сохранённая ставка этапа"
                          : "Previously saved stage rate",
                        disabled: true,
                      },
                    ]
                  : []),
              ]}
            />
          </label>
        )}
      {storeFunded && !stage.resultPricing && (
        <>
          <label className="grid gap-2 text-sm font-medium">
            {ru
              ? "Владелец, оплачивающий работу"
              : "Store owner funding the work"}
            <Select
              ui="shadcn"
              aria-label={
                ru
                  ? "Владелец, оплачивающий работу"
                  : "Store owner funding the work"
              }
              value={selectedOwner}
              placeholder={ru ? "Выберите владельца" : "Select an owner"}
              onValueChange={(payerSubjectId) =>
                updateStore({ payerSubjectId })
              }
              options={options.payers.map(({ id, name }) => ({
                value: id,
                label: name,
              }))}
            />
          </label>
          <p className="text-sm text-muted-foreground">
            {ru
              ? "Пустое поле означает «Без лимита»."
              : "Leave a field empty for no limit."}
          </p>
          <TextField
            label={ru ? "Лимит одного запуска в USD" : "Maximum USD per run"}
            value={perRun}
            onChange={(value) =>
              updateStore({
                maxRunAmount: value.replace(",", ".") || undefined,
              })
            }
          />
          <TextField
            label={ru ? "Общий лимит задачи в USD" : "Total USD limit per task"}
            value={total}
            onChange={(value) => updateStore({}, value.replace(",", "."))}
          />
          {stageMaximum && (
            <TextField
              label={ru ? "Лимит этапа в USD" : "Stage USD limit"}
              value={stageMaximum}
              onChange={(value) =>
                updateStore({
                  maxStageAmount: value.replace(",", ".") || undefined,
                })
              }
            />
          )}
          <p className="text-sm text-muted-foreground">
            {ru
              ? "Магазин платит агенту со своего USD-счёта. Общий лимит действует на все этапы задачи. Покупатель платит цену предложения."
              : "The store pays the agent from its USD account. The task limit covers all stages. The buyer pays the offer price."}
          </p>
        </>
      )}
      {!storeFunded &&
        (funding.orderFormula ||
          (individualService && !storeFunded && !previousStageRate)) && (
          <label className="grid gap-1 text-sm font-medium">
            {ru ? "Валюта кошелька" : "Wallet currency"}
            <Select
              ui="shadcn"
              aria-label={ru ? "Валюта кошелька" : "Wallet currency"}
              value={usd?.id ?? ""}
              disabled
              onValueChange={(currencyId) => update({ currencyId })}
              options={(usd ? [usd] : []).map(({ id, title }) => ({
                value: id,
                label: title,
              }))}
            />
          </label>
        )}
      {!storeFunded &&
        (funding.orderFormula ? (
          <p className="text-sm text-muted-foreground">
            {ru
              ? "Работа оплачивается по формуле предложения, сохранённой в заказе."
              : "Work is billed using the offer formula saved with the order."}
          </p>
        ) : (
          !individualService && (
            <>
              {stage.workFunding?.payer !== "customer" &&
                (stage.workFunding || legacyFunding) && (
                  <p className="text-sm text-foreground">
                    Сейчас действуют прежние условия оплаты. При сохранении
                    ставка для клиента станет нулевой. Чтобы брать плату за
                    новые вызовы ИИ, укажите коэффициент.
                  </p>
                )}
              {!usd && (
                <p role="status" className="text-sm text-muted-foreground">
                  {ru ? "Валюта USD недоступна." : "USD is unavailable."}
                </p>
              )}
              <TextField
                label="Коэффициент стоимости для клиента"
                value={funding.multiplier ?? "0"}
                onChange={(multiplier) => update({ multiplier })}
              />
              <p className="text-sm text-muted-foreground">
                {ru
                  ? "Стоимость вызова в USD умножается на коэффициент. При 0 клиент не оплачивает этот этап."
                  : "Multiply the provider cost in USD by this rate. A rate of 0 makes the stage free for the customer."}
              </p>
            </>
          )
        ))}
    </div>
  );
}
