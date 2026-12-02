import { IComponentPropsExtended, IModel, variant } from "./interface";
import { Component as AdminTableRow } from "../table-row";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table/Component";
import { Component as AdminForm } from "../form";

export function Component(props: IComponentPropsExtended) {
  return (
    <ParentComponent<IModel, typeof variant>
      {...props}
      module="host"
      name="metadata-to-file-storage-module-files"
      variant={props.variant}
      adminForm={() => (
        <AdminForm
          language={props.language}
          isServer={props.isServer}
          variant="admin-form"
        />
      )}
    >
      <div className="flex flex-col gap-6 pt-8 p-4">
        {props.data.map((entity, index) => {
          return (
            <AdminTableRow
              language={props.language}
              key={entity.id}
              module="host"
              name="metadata-to-file-storage-module-files"
              isServer={props.isServer}
              variant="admin-table-row"
              adminForm={props.adminForm}
              data={entity}
            />
          );
        })}
      </div>
    </ParentComponent>
  );
}
