import { Component as ClientComponent } from "./ClientComponent";
import records from "./data.json";
import type { IComponentProps } from "./interface";
export type { IComponentVariantProps } from "./interface";

export function RbacSubjectAdminV2Form({
  id = records[0].id,
  variant = "admin-v2-form",
}: IComponentProps) {
  const subject = records.find((item) => item.id === id);
  if (!subject)
    return (
      <p
        role="status"
        data-module="rbac"
        data-model="subject"
        data-variant={variant}
      >
        Subject unavailable.
      </p>
    );
  return <ClientComponent key={id} subject={subject} variant={variant} />;
}
