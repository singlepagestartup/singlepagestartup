"use client";

import { memo, useCallback, useEffect, useId, useRef, useState } from "react";
import type { ITokenCatalogProps, ITokenPackChoiceProps } from "./interface";

const TokenPackChoice = memo(function TokenPackChoice(
  props: ITokenPackChoiceProps,
) {
  return (
    <label className="relative min-w-0 cursor-pointer">
      <input
        type="radio"
        name={props.name}
        value={props.id}
        checked={props.selected}
        onChange={() => props.onSelect(props.id)}
        className="peer sr-only"
      />
      <span className="flex min-h-20 items-center justify-center rounded-xl border border-border bg-card p-4 text-center text-sm font-semibold hover:bg-muted peer-checked:border-foreground peer-checked:bg-muted peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-foreground">
        {props.title}
      </span>
    </label>
  );
});

export function Component(props: ITokenCatalogProps) {
  const id = useId();
  const offers = useRef<HTMLElement>(null);
  useEffect(() => {
    // The catalog can mount after Next.js has already tried to scroll to the fragment.
    if (window.location.hash === "#wallet-plans")
      offers.current?.scrollIntoView({ block: "start" });
  }, []);
  const [selectedId, setSelectedId] = useState(() => props.topups[0]?.id);
  const select = useCallback((productId: string) => {
    setSelectedId(productId);
  }, []);
  const selected =
    props.topups.find((product) => product.id === selectedId) ??
    props.topups[0];
  const ru = props.language === "ru";

  return (
    <div className="grid min-w-0 items-start gap-6 max-w-3xl">
      <section
        ref={offers}
        aria-labelledby={`${id}-topups`}
        className="min-w-0 scroll-mt-24"
      >
        <h2 id={`${id}-topups`} className="sr-only">
          {ru ? "Предложения банков" : "Bank deposit offers"}
        </h2>
        <a
          className="text-sm underline"
          href={`/${props.language}/rbac/subjects/billing-module/wallets`}
        >
          {ru ? "Счета и обмен валют" : "Accounts and currency exchange"}
        </a>
        {props.topups.length > 1 && (
          <fieldset className="mt-5">
            <legend className="mb-3 text-sm font-medium">
              {ru ? "Выберите предложение" : "Choose a deposit offer"}
            </legend>
            <div className="grid min-w-0 grid-cols-1 gap-3 min-[360px]:grid-cols-2 xl:grid-cols-3">
              {props.topups.map((product) => (
                <TokenPackChoice
                  key={product.id}
                  id={product.id}
                  title={product.title}
                  name={`${id}-pack`}
                  selected={selected?.id === product.id}
                  onSelect={select}
                />
              ))}
            </div>
          </fieldset>
        )}
        <div className="mt-5" key={selected?.id}>
          {selected?.card}
        </div>
      </section>
    </div>
  );
}
