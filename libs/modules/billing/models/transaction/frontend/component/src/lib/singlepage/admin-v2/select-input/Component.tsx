import type { IComponentPropsExtended } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/select-input/Component";

export function Component(props: IComponentPropsExtended) {
  return (
    <ParentComponent
      language={props.language}
      isServer={props.isServer}
      module="billing"
      name="transaction"
      label="Transaction"
      data={props.data}
      form={props.form}
      variant={props.variant}
      formFieldName={props.formFieldName}
      searchValue={props.searchValue}
      onSearchValueChange={props.onSearchValueChange}
      isSearching={props.isSearching}
      renderField={props.renderField ?? "purpose"}
      renderFunction={(entity) => `${entity.purpose} | ${entity.id}`}
    />
  );
}
