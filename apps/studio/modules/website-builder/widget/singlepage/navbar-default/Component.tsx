import type { IComponentProps } from "./interface";
import { NavbarDefault as ClientComponent } from "./ClientComponent";

export type { NavbarDefaultProps } from "./interface";

export { defaultNavbarDefaultProps } from "./fixtures";

export function NavbarDefault(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      language={props.language}
      catalog={props.catalog}
      activeHref={props.activeHref}
      subjectAccount={props.subjectAccount}
      cartButton={props.cartButton}
      brand={props.brand}
    />
  );
}
