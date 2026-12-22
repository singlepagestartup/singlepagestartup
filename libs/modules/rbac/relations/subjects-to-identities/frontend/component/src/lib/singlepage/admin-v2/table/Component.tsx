import type { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(
  props: IComponentPropsExtended & { showSelection?: boolean },
) {
  return (
    <ClientComponent
      data={props.data}
      readOnly={props.readOnly}
      allowCreate={props.allowCreate}
      isServer={props.isServer}
      variant={props.variant}
      className={props.className}
      adminForm={props.adminForm}
      detailsForm={props.detailsForm}
      relatedAdminForm={props.relatedAdminForm}
      leftModelAdminForm={props.leftModelAdminForm}
      rightModelAdminForm={props.rightModelAdminForm}
      leftModelAdminFormLabel={props.leftModelAdminFormLabel}
      rightModelAdminFormLabel={props.rightModelAdminFormLabel}
      page={props.page}
      limit={props.limit}
      debouncedSearch={props.debouncedSearch}
      offset={props.offset}
      relationTable={props.relationTable}
      children={props.children}
      language={props.language}
      subjectId={props.subjectId}
      identityId={props.identityId}
      showSelection={props.showSelection}
    />
  );
}
