import type { IComponentProps } from "./interface";
import { IdentityCardDefault as ClientComponent } from "./ClientComponent";
import { defaultIdentityCardDefaultProps } from "./fixtures";

export type { IIdentityFlowProps, IdentityCardDefaultProps } from "./interface";

export { defaultIdentityCardDefaultProps } from "./fixtures";

export function IdentityCardDefault(props: IComponentProps) {
  const viewProps = { ...defaultIdentityCardDefaultProps, ...props };
  return (
    <ClientComponent
      variant={viewProps.variant}
      embedded={viewProps.embedded}
      actions={viewProps.actions}
      renderFlow={viewProps.renderFlow}
      identity={viewProps.identity}
      lastOperationLabel={viewProps.lastOperationLabel}
      onAction={viewProps.onAction}
      onUpdate={viewProps.onUpdate}
    />
  );
}
