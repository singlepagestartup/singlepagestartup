import type { ISelectReaderProps, ISelectRenderProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";
import { Component as ClientReader } from "./client";

export function Component<M extends { id?: string }, V>(
  props: ISelectReaderProps<M, V> | ISelectRenderProps<M, V>,
) {
  if (props.isServer) {
    return null;
  }

  if ("api" in props && "Component" in props) {
    return (
      <ClientReader
        language={props.language}
        isServer={false}
        variant={props.variant}
        api={props.api}
        Component={props.Component}
        Skeleton={props.Skeleton}
        apiProps={props.apiProps}
        className={props.className}
        formFieldName={props.formFieldName}
        form={props.form}
        renderField={props.renderField}
        limit={props.limit}
        searchField={props.searchField}
        searchById={props.searchById}
        searchDebounceMs={props.searchDebounceMs}
        module={props.module}
        name={props.name}
        type={props.type}
        label={props.label}
        renderFunction={props.renderFunction}
      />
    );
  }

  return (
    <ClientComponent
      language={props.language}
      isServer={false}
      variant={props.variant}
      className={props.className}
      formFieldName={props.formFieldName}
      form={props.form}
      renderField={props.renderField}
      data={props.data}
      searchValue={props.searchValue}
      onSearchValueChange={props.onSearchValueChange}
      isSearching={props.isSearching}
      module={props.module}
      name={props.name}
      type={props.type}
      label={props.label}
      renderFunction={props.renderFunction}
    />
  );
}
