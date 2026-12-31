import { useId, useState } from "react";
import { banks, currencies, type Wallet } from "./fixture";
import { styles } from "./styles";

export function AccountSettings({
  wallet,
  language,
  onSave,
  onClose,
}: {
  wallet?: Wallet;
  language: "ru" | "en";
  onSave: (wallet: Wallet) => void;
  onClose: () => void;
}) {
  const en = language === "en";
  const id = useId();
  const [title, setTitle] = useState(wallet?.title ?? "");
  const [bank, setBank] = useState(wallet?.bank ?? "");
  const [codes, setCodes] = useState(
    wallet?.balances.map((balance) => balance.code) ?? ["RUB"],
  );
  const [error, setError] = useState(false);
  const invalidName = error && !title.trim();
  const invalidCurrencies = error && !codes.length;
  return (
    <form
      className={styles.panel + " grid gap-4 text-sm font-medium lg:max-w-2xl"}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!title.trim() || !codes.length) {
          setError(true);
          return;
        }
        onSave({
          id: wallet?.id ?? crypto.randomUUID().slice(0, 8),
          assignments: wallet?.assignments,
          title: title.trim(),
          bank,
          balances: codes.map(
            (code) =>
              wallet?.balances.find((b) => b.code === code) ?? {
                code,
                available: 0n,
                reserved: 0n,
              },
          ),
          history: wallet?.history ?? [],
        });
      }}
    >
      {wallet && (
        <h2 className="text-xl font-semibold">
          {en ? "Account settings" : "Настройки счёта"}
        </h2>
      )}
      <label className="grid min-w-0 gap-2">
        {en ? "Account name" : "Название счёта"}
        <input
          required
          autoFocus
          maxLength={120}
          className={styles.field}
          value={title}
          aria-invalid={invalidName}
          aria-describedby={invalidName ? id + "-name" : undefined}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      {invalidName && (
        <p role="alert" id={id + "-name"} className="text-destructive">
          {en ? "Enter an account name." : "Введите название счёта."}
        </p>
      )}
      {wallet && (
        <label className="grid min-w-0 gap-2">
          {en ? "Servicing bank" : "Обслуживающий банк"}
          <select
            value={bank}
            className={styles.field}
            onChange={(event) => setBank(event.target.value)}
          >
            {!wallet.bank && (
              <option value="">
                {en ? "No servicing bank" : "Без обслуживающего банка"}
              </option>
            )}
            {banks.map((b) => (
              <option key={b.id} value={b.id}>
                {b[language]}
              </option>
            ))}
          </select>
        </label>
      )}
      <fieldset
        className="grid min-w-0"
        aria-describedby={invalidCurrencies ? id + "-codes" : undefined}
      >
        <legend className="mb-2">
          {en ? "Account currencies" : "Валюты счёта"}
        </legend>
        {currencies.map((currency) => {
          const held =
            wallet?.assignments?.some((item) => item.code === currency.code) ||
            wallet?.balances.some(
              (b) =>
                b.code === currency.code &&
                (b.available !== 0n || b.reserved !== 0n),
            );
          return (
            <label
              key={currency.code}
              className="flex min-h-11 cursor-pointer items-center gap-3 font-normal has-disabled:cursor-default"
            >
              <input
                type="checkbox"
                className="size-5 shrink-0 rounded accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
                disabled={held}
                checked={codes.includes(currency.code)}
                onChange={(event) =>
                  setCodes(
                    event.target.checked
                      ? [...codes, currency.code]
                      : codes.filter((code) => code !== currency.code),
                  )
                }
              />
              {currency.code} · {currency[language]}
            </label>
          );
        })}
        {wallet?.balances.some(
          (b) => b.available !== 0n || b.reserved !== 0n,
        ) && (
          <p className="mt-2 font-normal text-muted-foreground">
            {en
              ? "Currencies with a remaining balance cannot be removed."
              : "Валюту с остатком на счёте нельзя отключить."}
          </p>
        )}
        {invalidCurrencies && (
          <p role="alert" id={id + "-codes"} className="text-destructive">
            {en
              ? "Choose at least one currency."
              : "Выберите хотя бы одну валюту."}
          </p>
        )}
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <button className={styles.primary} type="submit">
          {wallet
            ? en
              ? "Save changes"
              : "Сохранить изменения"
            : en
              ? "Create account"
              : "Создать счёт"}
        </button>
        <button className={styles.secondary} type="button" onClick={onClose}>
          {en ? "Cancel" : "Отмена"}
        </button>
      </div>
    </form>
  );
}
