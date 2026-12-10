import type { ICatalogContext } from "@sps/rbac/models/subject/sdk/model";
import { settingsFormStyles } from "@sps/shared-ui-shadcn";
import { Select } from "@sps/ui-adapter";
import { useId } from "react";

type OfferSettings = ICatalogContext["offers"][number]["settings"];
export type TPaymentTiming = "in-cart" | "fixed-result" | "metered";

export function offerPaymentTiming(settings: OfferSettings): TPaymentTiming {
  return settings.workPaymentMode ?? "in-cart";
}

export function offerPaymentSettings(
  timing: string,
  previous: OfferSettings = {},
): OfferSettings {
  if (timing === "in-cart") {
    const { workPaymentMode, ...settings } = previous;
    return settings;
  }
  if (timing === "metered") return previous;
  return { ...previous, standalone: true, workPaymentMode: "fixed-result" };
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
          ...(timing === "metered"
            ? [{ value: "metered", label: ru ? "По расходу" : "Usage-based" }]
            : []),
          {
            value: "in-cart",
            label: ru ? "При оформлении заказа" : "At checkout",
          },
          {
            value: "fixed-result",
            label: ru ? "По счёту за результат" : "Result invoice",
          },
        ]}
      />
    </div>
  );
}
