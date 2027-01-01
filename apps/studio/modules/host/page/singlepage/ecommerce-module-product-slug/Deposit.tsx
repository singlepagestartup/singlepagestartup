"use client";
import { useState } from "react";
import { Component as EcommerceModuleCart } from "../../../../ecommerce/cart";
import type { IComponentProps } from "./interface";
import { variant } from "./interface";
import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { Component as EcommerceModuleWidget } from "../../../../ecommerce/widget";
import { depositOverview } from "../../../../ecommerce/product";
import { WorkspacePage } from "../shared/WorkspacePage";
import { resolveFrameworkLink } from "../framework/navigation";
const wallets = resolveFrameworkLink("/rbac/subjects/billing-module/wallets");

export function Deposit({
  language = "en",
  state,
  multipleOffers,
  empty,
  longValues,
  unavailable,
}: IComponentProps = {}) {
  const [cart, setCart] = useState({ open: false, containsDeposit: false });
  const en = language === "en";
  const title = en ? depositOverview.product.title : "Пополнить счёт";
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
      <EcommerceModuleWidget
        variant="product-overview-default"
        product={
          en
            ? depositOverview.product
            : {
                ...depositOverview.product,
                title,
                category: "Личный счёт",
                shortDescription:
                  "Укажите сумму в рублях. Перед оплатой выберите счёт для зачисления и проверьте итог.",
                attributes: [],
              }
        }
        gallery={depositOverview.gallery}
        widgets={en ? depositOverview.widgets : []}
        purchase={
          <RbacModuleWidget
            variant="subject-me-ecommerce-module-deposit-find"
            cart={{ ...cart, onChange: setCart }}
            language={language}
            multipleOffers={multipleOffers}
            empty={empty}
            longValues={longValues}
            unavailable={unavailable}
            walletHref={en ? walletHref : walletHref + "&args=language:ru"}
            linkTarget={typeof wallets === "string" ? "_self" : wallets.target}
          />
        }
      />
    </WorkspacePage>
  );
}
