import { IComponentPropsExtended, IModel, variant } from "./interface";
import { Component as AdminTableRow } from "../table-row";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table/Component";
import { Component as AdminForm } from "../form";

export function Component(props: IComponentPropsExtended) {
  return (
    <ParentComponent<IModel, typeof variant>
      {...props}
      module="blog"
      name="widgets-to-website-builder-module-widgets"
      type="relation"
      variant={props.variant}
      adminForm={() => (
        <AdminForm
          language={props.language}
          isServer={false}
          variant="admin-form"
        />
      )}
    >
      <div className="flex flex-col gap-6 pt-8 p-4">
        {props.data.map((entity) => {
          return (
            <AdminTableRow
              language={props.language}
              key={entity.id}
              module="blog"
              name="widgets-to-website-builder-module-widgets"
              isServer={false}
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
