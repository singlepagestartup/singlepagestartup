import type { ICatalogContext } from "@sps/rbac/models/subject/sdk/model";
import { settingsFormStyles } from "@sps/shared-ui-shadcn";
import { Select } from "@sps/ui-adapter";
import { useId } from "react";

type OfferSettings = ICatalogContext["offers"][number]["settings"];
export type TPaymentTiming = "in-cart" | "after-acceptance";

export function offerPaymentTiming(settings: OfferSettings): TPaymentTiming {
  return settings.requiresResultAcceptance ? "after-acceptance" : "in-cart";
}

export function offerPaymentSettings(
  timing: string,
  previous: OfferSettings = {},
): OfferSettings {
  return {
    ...previous,
    requiresResultAcceptance: timing === "after-acceptance",
    ...(timing === "after-acceptance" && { standalone: true }),
  };
}

interface IPaymentTimingProps {
  settings?: OfferSettings;
  language?: string;
  onChange?: (timing: TPaymentTiming) => void;
}

export function PaymentTiming({
  settings = {},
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
        ]}
      />
    </div>
  );
}
