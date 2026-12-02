import { adminRecordsRoute } from "@sps/billing/models/transaction/sdk/model";
import { Component as AdminCard } from "@sps/shared-frontend-components/singlepage/admin-v2/card/Component";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  return (
    <AdminCard
      variant={props.variant}
      language={props.language}
      isServer={props.isServer}
      type="model"
      module="billing"
      name="transaction"
      apiRoute={adminRecordsRoute}
      href={`/${props.language}${ADMIN_BASE_PATH}/billing/transaction`}
      showCount={false}
    />
  );
}
