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
          ? "Оформите заказ по указанному тарифу и опишите задачу в чате. Стоимость работы спишется с вашего счёта в USD по фактическому расходу модели."
          : "Book at the listed rates and describe your task in the order chat. Your USD wallet pays for actual model usage."}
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
