import type { IComponentProps } from "./interface";
import { IdentityFindDefault as ClientComponent } from "./ClientComponent";
import { defaultIdentityFindDefaultProps } from "./fixtures";

export type { IdentityFindDefaultProps } from "./interface";

export { defaultIdentityFindDefaultProps } from "./fixtures";

export function IdentityFindDefault(props?: IComponentProps) {
  const viewProps = { ...defaultIdentityFindDefaultProps, ...props };
  return (
    <ClientComponent
      variant={viewProps.variant}
      title={viewProps.title}
      description={viewProps.description}
      emptyLabel={viewProps.emptyLabel}
      identities={viewProps.identities}
    />
  );
}
