import { IComponentPropsExtended, IModel, variant } from "./interface";
import { Component as AdminTableRow } from "../table-row";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table/Component";
import { Component as AdminForm } from "../form";

export function Component(props: IComponentPropsExtended) {
  return (
    <ParentComponent<IModel, typeof variant>
      {...props}
      module="knowledge"
      name="sources-to-file-storage-module-files"
      type="relation"
      variant={props.variant}
      adminForm={(adminFormProps) => {
        return (
          <AdminForm
            language={props.language}
            isServer={adminFormProps.isServer}
            variant="admin-form"
            data={adminFormProps.data}
          />
        );
      }}
    >
      <div className="flex flex-col gap-6 pt-8 p-4">
        {props.data.map((entity, index) => {
          return (
            <AdminTableRow
              language={props.language}
              key={index}
              module="knowledge"
              name="sources-to-file-storage-module-files"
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
