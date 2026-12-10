import { IComponentPropsExtended, IModel, variant } from "./interface";
import { Component as AdminTableRow } from "../table-row";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table/Component";

export function Component(props: IComponentPropsExtended) {
  return (
    <ParentComponent<IModel, typeof variant> {...props}>
      {props.data.map((entity, index) => {
        return (
          <AdminTableRow
            language={props.language}
            key={index}
            module="website-builder"
            name="logotypes-to-file-storage-module-files"
            type="relation"
            isServer={props.isServer}
            variant="admin-table-row"
            data={entity}
          />
        );
      })}
    </ParentComponent>
  );
}
