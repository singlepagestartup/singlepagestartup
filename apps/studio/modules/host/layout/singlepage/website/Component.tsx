import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IWebsiteLayoutProps } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      children={props.children}
      language={props.language}
      activeHref={props.activeHref}
      footer={props.footer}
      signedIn={props.signedIn}
      subjectAccount={props.subjectAccount}
      cartButton={props.cartButton}
      cartDrawer={props.cartDrawer}
      cartCount={props.cartCount}
      initialCartItems={props.initialCartItems}
    />
  );
}
