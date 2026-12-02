import type { IServicePaymentTimingProps } from "./interface";

export function ServicePaymentTiming({
  language,
  afterAcceptance,
  workMetered,
}: IServicePaymentTimingProps) {
  if (workMetered) {
    return (
      <>
        {language === "ru"
          ? "Выберите кошелёк в USD и подтвердите тариф в чате заказа. Магазин получит оплату за фактический расход модели."
          : "Choose a USD wallet and approve the rate in the order chat. Your wallet pays for measured model usage."}
      </>
    );
  }
  const labels =
    language === "ru"
      ? {
          acceptance: "Оплата после того, как вы примете версию в чате заказа.",
          checkout: "Оплата при оформлении заказа.",
        }
      : {
          acceptance:
            "Payment is due after you accept a version in the order chat.",
          checkout: "Payment is due at checkout.",
        };
  return <>{afterAcceptance ? labels.acceptance : labels.checkout}</>;
}
