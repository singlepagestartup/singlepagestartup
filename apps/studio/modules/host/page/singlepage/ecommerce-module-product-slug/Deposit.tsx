"use client";
import { useState } from "react";
import { Component as EcommerceModuleCart } from "../../../../ecommerce/cart";
import type { IComponentProps } from "./interface";
import { variant } from "./interface";
import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { depositOverview } from "../../../../ecommerce/product";
import { WorkspacePage } from "../shared/WorkspacePage";
import { resolveFrameworkLink } from "../framework/navigation";
const wallets = resolveFrameworkLink("/rbac/subjects/money");

export function Deposit({
  language = "en",
  state,
  empty,
  longValues,
  unavailable,
}: IComponentProps = {}) {
  const [cart, setCart] = useState({ open: false, containsDeposit: false });
  const en = language === "en";
  const title = en ? depositOverview.product.title : "Пополнить счёт";
  const walletHref =
    typeof wallets === "string"
      ? wallets
      : wallets.href + (en ? "" : "&args=language:ru");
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
      <RbacModuleWidget
        variant="subject-me-ecommerce-module-deposit-find"
        cart={{ ...cart, onChange: setCart }}
        language={language}
        empty={empty}
        longValues={longValues}
        unavailable={unavailable}
        walletHref={walletHref}
        linkTarget={typeof wallets === "string" ? "_self" : wallets.target}
      />
    </WorkspacePage>
  );
}
