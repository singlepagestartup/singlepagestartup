import type { IComponentProps } from "./interface";
import { CrmFormDefault as ClientComponent } from "./ClientComponent";
import { defaultCrmFormDefaultProps } from "./fixtures";

export type { CrmFormDefaultProps } from "./interface";

export { defaultCrmFormDefaultProps } from "./fixtures";

export function CrmFormDefault(props?: IComponentProps) {
  const viewProps = { ...defaultCrmFormDefaultProps, ...props };
  return (
    <ClientComponent
      variant={viewProps.variant}
      form={viewProps.form}
      disabled={viewProps.disabled}
      subjectName={viewProps.subjectName}
      embedded={viewProps.embedded}
    />
  );
}
