import type { IServicePaymentTimingProps } from "./interface";

export function ServicePaymentTiming({
  language,
  fixedResult,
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
          acceptance: "Посмотрите черновик и оплатите счёт в чате заказа.",
          checkout: "Оплата при оформлении заказа.",
        }
      : {
          acceptance:
            "Preview the draft and pay the invoice in the order chat.",
          checkout: "Payment is due at checkout.",
        };
  return <>{fixedResult ? labels.acceptance : labels.checkout}</>;
}
