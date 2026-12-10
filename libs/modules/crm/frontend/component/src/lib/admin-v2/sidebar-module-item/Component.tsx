import { workflowModels } from "../../admin/workflow/resources";
import { workflowModelComponents } from "../../admin/workflow/models";
import { cn, isAdminRoute } from "@sps/shared-frontend-client-utils";
import { Button } from "@sps/shared-ui-shadcn";
import { ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { IComponentProps } from "./interface";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";
import { Component as Form } from "./form/Component";
import { Component as Input } from "./input/Component";
import { Component as Option } from "./option/Component";
import { Component as Request } from "./request/Component";
import { Component as Step } from "./step/Component";
import { Component as Widget } from "./widget/Component";

export function Component(props: IComponentProps) {
  const isCurrentModule = isAdminRoute(props.url, "crm");

  return (
    <div
      className={cn(
        "rounded-md",
        props.className,
        isCurrentModule &&
          "bg-slate-50 border " +
            (isCurrentModule ? "border-black" : "border-slate-200") +
            " p-1.5",
      )}
    >
      <Button
        asChild
        type="button"
        variant="outline"
        data-module="crm"
        className={cn(
          "!w-full justify-between rounded-md border px-3 py-2 text-left text-sm",
          isCurrentModule
            ? "border-black bg-slate-900 text-white shadow-sm hover:bg-slate-900 hover:text-white"
            : "border-transparent text-slate-700 hover:border-slate-200 hover:bg-white",
        )}
      >
        <Link href={ADMIN_BASE_PATH + "/crm"}>
          <span className="inline-flex min-w-0 items-center gap-2">
            <span className="truncate">Crm</span>
          </span>

          <span className="inline-flex items-center gap-1.5">
            {isCurrentModule ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </span>
        </Link>
      </Button>

      {isCurrentModule ? (
        <div className="mt-2 space-y-1 pl-3">
          {workflowModels.map((name) => {
            const Model = workflowModelComponents[name];
            return (
              <Model
                key={name}
                variant="admin-v2-sidebar-item"
                language={props.language}
                isServer={props.isServer}
                href={`/${props.language}${ADMIN_BASE_PATH}/crm/${name}`}
                isActive={isAdminRoute(props.url, "crm", name)}
              />
            );
          })}
          <Form
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <Input
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <Option
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <Request
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <Step
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <Widget
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
        </div>
      ) : null}
    </div>
  );
}
