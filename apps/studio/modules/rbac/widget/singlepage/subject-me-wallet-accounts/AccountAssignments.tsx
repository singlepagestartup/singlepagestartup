import { useState } from "react";
import type { Wallet } from "./fixture";
import { styles } from "./styles";

export function AccountAssignments({
  wallet,
  language,
  update,
}: {
  wallet: Wallet;
  language: "ru" | "en";
  update: (next: Wallet) => void;
}) {
  const [message, setMessage] = useState("");
  const ru = language === "ru";
  const assignments = wallet.assignments ?? [];
  const canFund =
    wallet.bank &&
    wallet.balances.some((balance) => balance.code === "USD") &&
    !assignments.some((item) => item.role === "work-funding");
  return (
    <section className={styles.panel + " grid gap-3 lg:max-w-2xl"}>
      <h3 className="text-base font-semibold">
        {ru ? "Назначения счёта" : "Account assignments"}
      </h3>
      <ul className="grid gap-3">
        {assignments.map((row) => {
          const label =
            (row.role === "work-funding"
              ? ru
                ? "Оплата работ"
                : "Work funding"
              : ru
                ? "Приём платежей"
                : "Accept payments") +
            " · " +
            row.code;
          const disconnect = ru ? "Отключить" : "Disconnect";
          return (
            <li
              key={row.code + row.role}
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span>{label}</span>
              <button
                type="button"
                className={styles.secondary}
                aria-label={disconnect + " · " + label}
                onClick={() => {
                  update({
                    ...wallet,
                    assignments: assignments.filter((item) => item !== row),
                  });
                  setMessage(ru ? "Счёт отключён." : "Account disconnected.");
                }}
              >
                {disconnect}
              </button>
            </li>
          );
        })}
      </ul>
      {canFund && (
        <button
          type="button"
          className={styles.secondary + " justify-self-start"}
          onClick={() => {
            update({
              ...wallet,
              assignments: [
                ...assignments,
                { code: "USD", role: "work-funding" },
              ],
            });
            setMessage(ru ? "Назначение сохранено." : "Assignment saved.");
          }}
        >
          {ru ? "Назначить для оплаты работ" : "Use for work payments"}
        </button>
      )}
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
    </section>
  );
}
