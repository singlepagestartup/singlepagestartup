import { variant, type IComponentProps } from "./interface";
import { styles } from "../../shared/styles";
import { CopyIdentifier } from "../../shared/CopyIdentifier";

export function Component({ id, language, hasFundingBank }: IComponentProps) {
  const en = language === "en";
  return (
    <section
      data-module="billing"
      data-model="wallet"
      data-id={id}
      data-variant={variant}
      data-ds-block="billing.wallet.employee-payout"
      className={styles.panel + " grid min-w-0 gap-3"}
    >
      <h3 className="text-base font-semibold">
        {en ? "Employee payouts" : "Выплаты сотруднику"}
      </h3>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm">
        <span>{en ? "Employee account" : "Счёт сотрудника"}</span>
        <CopyIdentifier id={id} language={language} />
      </div>
      <p className="text-sm text-muted-foreground">
        {hasFundingBank
          ? en
            ? "The store pays this employee in USD."
            : "Выплаты поступают на счёт сотрудника в USD."
          : en
            ? "Set up USD funding for the store. The employee account will connect to the bank on the first payout."
            : "Назначьте магазину счёт для оплаты работ в USD. Счёт сотрудника подключится к банку при первой выплате."}
      </p>
    </section>
  );
}
