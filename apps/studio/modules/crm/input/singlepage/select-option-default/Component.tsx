import type { IComponentProps } from "./interface";
import { CrmInputSelectOptionDefault as ClientComponent } from "./ClientComponent";
import { defaultCrmInputSelectOptionDefaultProps } from "./fixtures";

export type { CrmInputSelectOptionDefaultProps } from "./interface";

export { defaultCrmInputSelectOptionDefaultProps } from "./fixtures";

export { Select } from "./ClientComponent";

export function CrmInputSelectOptionDefault(props?: IComponentProps) {
  const viewProps = { ...defaultCrmInputSelectOptionDefaultProps, ...props };
  return (
    <ClientComponent
      variant={viewProps.variant}
      disabled={viewProps.disabled}
      input={viewProps.input}
      namePrefix={viewProps.namePrefix}
    />
  );
}
