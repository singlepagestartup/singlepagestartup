import { Component as Form } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { RecordFields } from "@sps/shared-frontend-components/singlepage/admin-v2/form/RecordFields";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  const transaction = props.status === "success" ? props.data : undefined;
  return (
    <Form
      module="billing"
      name="transaction"
      type="model"
      id={transaction?.id}
      language={props.language}
      variant="admin-v2-form"
      isServer={false}
      title="View Transaction"
    >
      {props.invalidId && <p role="alert">This transaction ID is invalid.</p>}
      {props.status === "error" && !props.invalidId && (
        <p role="alert">Could not load the transaction.</p>
      )}
      {props.status === "pending" && <p role="status">Loading transaction…</p>}
      {props.status === "success" && !transaction && (
        <p>Transaction not found.</p>
      )}
      {transaction && (
        <RecordFields
          record={{
            ...transaction,
            amount:
              formatCurrencyAmount(transaction.amount, props.language) +
              " " +
              (props.currency?.slug.toUpperCase() ?? transaction.currencyId),
          }}
          language={props.language}
        />
      )}
    </Form>
  );
}
