import Link from "next/link";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";
import { workflowModels } from "../../admin/workflow/resources";
import { workflowModelComponents } from "../../admin/workflow/models";
import { WorkflowTable } from "../../admin/workflow/client";
import { IComponentProps } from "./interface";
import { getAdminRoutePath } from "@sps/shared-frontend-client-utils";
import { Component as Form } from "./form";
import { Component as Input } from "./input";
import { Component as Option } from "./option";
import { Component as Request } from "./request";
import { Component as Step } from "./step";
import { Component as Widget } from "./widget";

export function Component(props: IComponentProps) {
  const adminPath = getAdminRoutePath(props.url);
  const [, module, resourceName, recordId, ...remaining] = adminPath.split("/");
  if (module !== "crm") {
    return null;
  }
  const isOverviewRoute = adminPath === "/crm";
  const resource = remaining.length
    ? undefined
    : workflowModels.find((name) => name === resourceName);
  const Model = resource ? workflowModelComponents[resource] : undefined;
  const crmHref = `/${props.language}${ADMIN_BASE_PATH}/crm`;

  return (
    <main className="flex-1 overflow-auto bg-background p-6">
      <div className="mx-auto max-w-7xl space-y-4">
        {isOverviewRoute ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {workflowModels.map((name) => {
              const Model = workflowModelComponents[name];
              return (
                <Model
                  key={name}
                  variant="admin-v2-card"
                  language={props.language}
                  isServer={props.isServer}
                  href={`${crmHref}/${name}`}
                />
              );
            })}
            <Form
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Input
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Option
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Request
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Step
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Widget
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
          </div>
        ) : null}

        {Model && recordId ? (
          <>
            <Link
              href={`${crmHref}/${resource}`}
              className="text-sm text-muted-foreground hover:underline"
            >
              Back to {resource}s
            </Link>
            <Model
              key={`${resource}:${recordId}`}
              variant="admin-v2-form"
              language={props.language}
              isServer={false}
              data={{ id: recordId }}
            />
          </>
        ) : (
          resource && (
            <WorkflowTable
              key={resource}
              language={props.language}
              resource={resource}
            />
          )
        )}
        <Form
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Input
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Option
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Request
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Step
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Widget
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
      </div>
    </main>
  );
}
