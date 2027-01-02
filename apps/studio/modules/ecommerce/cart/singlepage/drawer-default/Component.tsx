import type { IComponentProps } from "./interface";
import { CartDrawerDefault as ClientComponent } from "./ClientComponent";
import { defaultCartDrawerDefaultProps } from "./fixtures";

export type { CartDrawerDefaultProps } from "./interface";

export { defaultCartDrawerDefaultProps } from "./fixtures";

export function CartDrawerDefault(props?: IComponentProps) {
  const viewProps = { ...defaultCartDrawerDefaultProps, ...props };
  return (
    <ClientComponent
      variant={viewProps.variant}
      emptyLanguage={viewProps.emptyLanguage}
      items={viewProps.items}
      isOpen={viewProps.isOpen}
      checkoutHref={viewProps.checkoutHref}
      productsHref={viewProps.productsHref}
      onClose={viewProps.onClose}
      onClear={viewProps.onClear}
      onDecrease={viewProps.onDecrease}
      onIncrease={viewProps.onIncrease}
      onRemove={viewProps.onRemove}
      purchaseScenario={viewProps.purchaseScenario}
    />
  );
}
