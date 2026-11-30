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
  options: ICrmWorkspaceOptions;
  onChange: (patch: Partial<IFunnelStage>) => void;
}

export function StageFunding({
  stage,
  individualService,
  language,
  legacyFunding,
  options,
  onChange,
}: IStageFundingProps) {
  const token =
    options.currencies.find((item) => item.slug?.toLowerCase() === "token") ??
    (options.currencies.length === 1 ? options.currencies[0] : undefined);
  const funding = customerStageFunding(stage, token?.id ?? "");

  function update(patch: Partial<typeof funding>) {
    onChange({ workFunding: { ...funding, ...patch } });
  }

  const ru = language === "ru";
  const storeFunded = Boolean(
    stage.workFunding?.payerSubjectId ||
    (!stage.workFunding && legacyFunding?.payer === "store-owner"),
  );
  const previousStageRate =
    individualService &&
    !funding.orderFormula &&
    Boolean(Number(funding.multiplier));
  return (
    <div className="grid gap-3">
      {individualService && !stage.resultPricing && (
        <label className="grid gap-2 text-sm font-medium">
          {ru ? "Как рассчитывать стоимость работы" : "Work pricing"}
          <Select
            ui="shadcn"
            aria-label={
              ru ? "Как рассчитывать стоимость работы" : "Work pricing"
            }
            value={
              funding.orderFormula
                ? "formula"
                : storeFunded
                  ? "store"
                  : previousStageRate
                    ? "previous"
                    : "included"
            }
            onValueChange={(value) =>
              update(
                value === "formula"
                  ? { orderFormula: true, multiplier: undefined }
                  : { orderFormula: undefined, multiplier: "0" },
              )
            }
            options={[
              {
                value: "formula",
                label: ru ? "По формуле предложения" : "Offer pricing formula",
              },
              {
                value: "included",
                label: ru ? "Без доплаты за работу" : "No separate work charge",
              },
              ...(storeFunded
                ? [
                    {
                      value: "store",
                      label: ru ? "За счёт магазина" : "Funded by the store",
                      disabled: true,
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
      {(funding.orderFormula ||
        (individualService && !storeFunded && !previousStageRate)) && (
        <label className="grid gap-1 text-sm font-medium">
          {ru ? "Валюта кошелька" : "Wallet currency"}
          <Select
            ui="shadcn"
            aria-label={ru ? "Валюта кошелька" : "Wallet currency"}
            value={funding.currencyId}
            onValueChange={(currencyId) => update({ currencyId })}
            options={options.currencies.map(({ id, title }) => ({
              value: id,
              label: title,
            }))}
          />
        </label>
      )}
      {funding.orderFormula ? (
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
                  Сейчас действуют прежние условия оплаты. При сохранении ставка
                  для клиента станет нулевой. Чтобы брать плату за новые вызовы
                  ИИ, укажите коэффициент.
                </p>
              )}
            {!token && (
              <p role="status" className="text-sm text-muted-foreground">
                Валюта Token недоступна.
              </p>
            )}
            <TextField
              label="Коэффициент стоимости для клиента"
              value={funding.multiplier ?? "0"}
              onChange={(multiplier) => update({ multiplier })}
            />
            <p className="text-sm text-muted-foreground">
              Стоимость вызова модели переводится в Token по курсу пополнения и
              умножается на коэффициент. При 0 этап бесплатен для клиента.
            </p>
          </>
        )
      )}
    </div>
  );
}
