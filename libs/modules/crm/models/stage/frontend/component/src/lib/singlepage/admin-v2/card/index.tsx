import { adminRecordsRoute } from "@sps/crm/models/stage/sdk/model";
import { Component as AdminCard } from "@sps/shared-frontend-components/singlepage/admin-v2/card/Component";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <AdminCard
      {...props}
      type="model"
      module="crm"
      name="stage"
      apiRoute={adminRecordsRoute}
      showCount={false}
    />
  );
}
