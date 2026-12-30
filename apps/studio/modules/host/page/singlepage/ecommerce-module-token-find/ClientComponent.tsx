"use client";
import { useState } from "react";
import { Component as EcommerceModuleCart } from "../../../../ecommerce/cart";
import type { IComponentProps } from "./interface";
import { variant } from "./interface";
import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { WorkspacePage } from "../shared/WorkspacePage";
import { resolveFrameworkLink } from "../framework/navigation";
import sourceText from "../framework/Tokens/page.md?raw";
import { parseTokenPage } from "../framework/Tokens/content";

const { labels, exchange, work } = parseTokenPage(sourceText);
const wallets = resolveFrameworkLink(labels["wallet-href"]);
const services = resolveFrameworkLink(labels["services-href"]);

export function Component({
  language = "ru",
  state,
  empty,
  longValues,
  unavailable,
}: IComponentProps = {}) {
  const [cart, setCart] = useState({ open: false, containsDeposit: false });
  const en = language === "en";
  const title = en ? "Add funds" : "Пополнить счёт";
  const walletHref = typeof wallets === "string" ? wallets : wallets.href;
  return (
    <WorkspacePage
      variant={variant}
      path="/ecommerce"
      language={language}
      title={title}
      state={state}
      cartButton={
        <EcommerceModuleCart
          variant="button-default"
          label={en ? "Open cart" : "Открыть корзину"}
          count={cart.containsDeposit ? 1 : 0}
          onClick={() => setCart((current) => ({ ...current, open: true }))}
        />
      }
    >
      <WebsiteBuilderModuleWidget
        variant="content-ecommerce-default"
        title={title}
      >
        <RbacModuleWidget
          variant="subject-me-ecommerce-module-token-find"
          cart={{ ...cart, onChange: setCart }}
          language={language}
          empty={empty}
          longValues={longValues}
          unavailable={unavailable}
          walletHref={
            en ? walletHref.replace(/--default$/, "--english") : walletHref
          }
          linkTarget={typeof wallets === "string" ? "_self" : wallets.target}
        />
        <details className="mt-6 max-w-3xl text-sm">
          <summary className="min-h-11 w-fit cursor-pointer rounded-xl py-3 font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">
            {en ? "Deposit terms" : "Условия пополнения"}
          </summary>
          <div className="mt-2 grid gap-2 leading-6 text-muted-foreground">
            <h2 className="text-base font-semibold text-foreground">
              {en ? "Exchanging RUB for USD" : exchange.title}
            </h2>
            <p>
              {en
                ? "Choose USD in your account. The bank shows the rate, fees and final amounts before you confirm."
                : exchange.paragraphs[0]}
            </p>
            <h2 className="mt-2 text-base font-semibold text-foreground">
              {en ? "Agent fees" : work.title}
            </h2>
            <p>
              {en
                ? "Agent orders are charged in USD based on actual model usage. For example, a 20% markup on 0.12 USD gives a total of 0.144 USD. The store keeps 0.024 USD."
                : work.paragraphs[0]}
            </p>
            <a
              href={typeof services === "string" ? services : services.href}
              target={typeof services === "string" ? "_self" : services.target}
              className="min-h-11 w-fit rounded-xl py-3 font-medium text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {en ? "Browse agents" : labels.services}
            </a>
          </div>
        </details>
      </WebsiteBuilderModuleWidget>
    </WorkspacePage>
  );
}
