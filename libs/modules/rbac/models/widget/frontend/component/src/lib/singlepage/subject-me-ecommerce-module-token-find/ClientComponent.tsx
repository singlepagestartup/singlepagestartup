"use client";

import { ArrowUpRight, Wallet } from "lucide-react";
import { memo, useCallback, useEffect, useId, useRef, useState } from "react";
import type { ITokenCatalogProps, ITokenPackChoiceProps } from "./interface";

const TokenPackChoice = memo(function TokenPackChoice(
  props: ITokenPackChoiceProps,
) {
  return (
    <label className="flex min-h-12 min-w-0 cursor-pointer items-center gap-3 rounded-xl border border-input bg-card p-4 text-sm font-medium hover:bg-muted has-checked:border-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2">
      <input
        type="radio"
        name={props.name}
        value={props.id}
        checked={props.selected}
        onChange={() => props.onSelect(props.id)}
        className="size-5 shrink-0 accent-foreground"
      />
      <span className="min-w-0 [overflow-wrap:anywhere]">{props.title}</span>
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
    <div className="w-full min-w-0 [overflow-wrap:anywhere]">
      <section
        ref={offers}
        aria-labelledby={`${id}-topups`}
        className="min-w-0 scroll-mt-24 space-y-6"
      >
        <h2 id={`${id}-topups`} className="sr-only">
          {ru ? "Предложения банков" : "Bank deposit offers"}
        </h2>
        {props.topups.length > 1 && (
          <fieldset className="min-w-0">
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
        <div key={selected?.id}>{selected?.card}</div>
        <a
          className="inline-flex min-h-11 w-fit items-center gap-2 rounded-xl text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
          href={`/${props.language}/rbac/subjects/billing-module/wallets`}
        >
          <Wallet aria-hidden className="size-5 shrink-0" />
          {ru ? "Счета и обмен валют" : "Accounts and currency exchange"}
          <ArrowUpRight aria-hidden className="size-5 shrink-0" />
        </a>
      </section>
    </div>
  );
}
