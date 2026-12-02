import Link from "next/link";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";
import { workflowResources } from "../../admin/workflow/resources";
import { WorkflowTable } from "../../admin/workflow/client";
import { IComponentProps } from "./interface";
import {
  getAdminRoutePath,
  isAdminRoute,
} from "@sps/shared-frontend-client-utils";
import { Component as Form } from "./form";
import { Component as Input } from "./input";
import { Component as Option } from "./option";
import { Component as Request } from "./request";
import { Component as Step } from "./step";
import { Component as Widget } from "./widget";

export function Component(props: IComponentProps) {
  const isCurrentModule = isAdminRoute(props.url, "crm");
  const isOverviewRoute = getAdminRoutePath(props.url) === "/crm";

  const resource = workflowResources.find((name) =>
    isAdminRoute(props.url, "crm", name),
  );

  if (!isCurrentModule) {
    return null;
  }

  return (
    <main className="flex-1 overflow-auto bg-background p-6">
      <div className="mx-auto max-w-7xl space-y-4">
        {isOverviewRoute ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {workflowResources.map((name) => (
              <Link
                key={name}
                className="rounded-md border p-4 font-semibold hover:bg-muted"
                href={ADMIN_BASE_PATH + "/crm/" + name}
              >
                {name}
              </Link>
            ))}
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

        {resource && <WorkflowTable key={resource} resource={resource} />}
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
