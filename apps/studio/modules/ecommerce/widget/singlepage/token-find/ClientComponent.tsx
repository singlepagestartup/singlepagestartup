"use client";

import { useId, useState } from "react";
import type { IComponentPropsExtended } from "./interface";

export function Component({ walletHref, linkTarget }: IComponentPropsExtended) {
  const id = useId();
  const [rubles, setRubles] = useState("100");
  return (
    <section
      data-module="ecommerce"
      data-model="widget"
      data-variant="token-find"
      className="mx-auto grid max-w-xl gap-5 rounded-md border bg-card p-6"
    >
      <h1 className="text-2xl font-semibold">Fund your wallet in RUB</h1>
      <label htmlFor={id}>Deposit amount in rubles</label>
      <input
        id={id}
        value={rubles}
        type="text"
        inputMode="decimal"
        onChange={(event) => setRubles(event.target.value)}
        className="min-h-11 rounded-md border bg-background px-3"
      />
      <p aria-live="polite">
        {/^\d+(?:[,.]\d{1,2})?$/.test(rubles) && /[1-9]/.test(rubles)
          ? `A confirmed payment credits ${rubles} RUB to the selected account.`
          : "Enter an amount of at least one kopeck, with up to two decimal places."}
      </p>
      <p>
        Use your bank to exchange RUB for USD. The bank shows its rate and fees
        before you confirm. Agent orders charge the selected USD balance.
      </p>
      <a
        href={walletHref}
        target={linkTarget}
        className="w-fit rounded-md border px-4 py-2 font-medium"
      >
        Wallets and exchange
      </a>
    </section>
  );
}
