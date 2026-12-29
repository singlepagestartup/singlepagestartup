import Link from "next/link";
import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  if (
    props.purchaseConfiguration?.quote.productKind === "deposit" &&
    props.data.authenticated === false
  ) {
    if (props.hideWhenIdle) return null;
    return (
      <Link
        href={`/${props.language}/rbac/subject/authentication/select-method`}
        className="text-sm underline underline-offset-4"
      >
        {props.language === "ru"
          ? "Войдите, чтобы выбрать счёт для пополнения"
          : "Sign in to choose an account to top up"}
      </Link>
    );
  }
  return (
    <ClientComponent
      key={`${props.data.id}:${props.ecommerceModuleProduct.id}:${props.ecommerceModuleStore?.id ?? ""}`}
      isServer={props.isServer}
      variant={props.variant}
      className={props.className}
      ecommerceModuleProduct={props.ecommerceModuleProduct}
      data={props.data}
      language={props.language}
      ecommerceModuleStore={props.ecommerceModuleStore}
      purchaseConfiguration={props.purchaseConfiguration}
      hideWhenIdle={props.hideWhenIdle}
      onQuoteStale={props.onQuoteStale}
    />
  );
}
