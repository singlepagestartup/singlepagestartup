import type { ICatalogContext } from "@sps/rbac/models/subject/sdk/model";
import { settingsFormStyles } from "@sps/shared-ui-shadcn";
import { Select } from "@sps/ui-adapter";
import { useId } from "react";

type OfferSettings = ICatalogContext["offers"][number]["settings"];
export type TPaymentTiming =
  "in-cart" | "after-acceptance" | "work-formula" | "legacy-tokens";

export function offerPaymentTiming(settings: OfferSettings): TPaymentTiming {
  if (settings.workTokenPricing) {
    return settings.workTokenPricing.multiplier === undefined
      ? "work-formula"
      : "legacy-tokens";
  }
  return settings.requiresResultAcceptance ? "after-acceptance" : "in-cart";
}

export function offerPaymentSettings(
  timing: string,
  currencyId: string | undefined,
  previous: OfferSettings = {},
): OfferSettings {
  if (timing === "legacy-tokens") return previous;
  if (timing === "work-formula" && !currencyId)
    throw new Error("Token currency is unavailable.");
  const { workTokenPricing: _previousPricing, ...settings } = previous;
  return {
    ...settings,
    requiresResultAcceptance: timing === "after-acceptance",
    ...(timing !== "in-cart" && { standalone: true }),
    ...(timing === "work-formula" &&
      currencyId && { workTokenPricing: { currencyId } }),
  };
}

interface IPaymentTimingProps {
  settings?: OfferSettings;
  currencyId?: string;
  language?: string;
  onChange?: (timing: TPaymentTiming) => void;
}

export function PaymentTiming({
  settings = {},
  currencyId,
  language,
  onChange,
}: IPaymentTimingProps) {
  const id = useId();
  const ru = language === "ru";
  const timing = offerPaymentTiming(settings);
  return (
    <div className={settingsFormStyles.label}>
      <label htmlFor={id}>
        {ru ? "Когда платит покупатель" : "When the customer pays"}
      </label>
      <Select
        id={id}
        ui="shadcn"
        name="paymentTiming"
        className={settingsFormStyles.field}
        defaultValue={timing}
        onValueChange={(value) => onChange?.(value as TPaymentTiming)}
        options={[
          {
            value: "in-cart",
            label: ru ? "При оформлении заказа" : "At checkout",
          },
          {
            value: "after-acceptance",
            label: ru
              ? "После приёмки результата"
              : "After accepting the result",
          },
          {
            value: "work-formula",
            label: ru
              ? "По мере работы агента · формула товара"
              : "As the agent works · product formula",
            disabled: !currencyId,
          },
          ...(timing === "legacy-tokens"
            ? [
                {
                  value: "legacy-tokens",
                  label: ru
                    ? "Токены по прежнему тарифу"
                    : "Existing token tariff",
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}
