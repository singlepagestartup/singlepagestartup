import { IComponentPropsExtended, IModel, variant } from "./interface";
import { Component as AdminTableRow } from "../table-row";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table/Component";

export function Component(props: IComponentPropsExtended) {
  return (
    <ParentComponent<IModel, typeof variant>
      {...props}
      module="social"
      name="profiles-to-skills"
      variant={props.variant}
    >
      <div className="flex flex-col gap-6 pt-8 p-4">
        {props.data.map((entity) => {
          return (
            <AdminTableRow
              language={props.language}
              key={entity.id}
              module="social"
              name="profiles-to-skills"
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
