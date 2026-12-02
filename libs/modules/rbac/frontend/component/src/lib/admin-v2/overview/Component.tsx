import { IComponentProps } from "./interface";
import {
  getAdminRoutePath,
  isAdminRoute,
} from "@sps/shared-frontend-client-utils";
import { Component as Action } from "./action";
import { Component as Identity } from "./identity";
import { Component as Permission } from "./permission";
import { Component as Role } from "./role";
import { Component as Subject } from "./subject";
import { Component as Widget } from "./widget";
import { Component as SubjectTransactions } from "../../admin/subjects-to-billing-module-transactions/Component";
import Link from "next/link";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";

export function Component(props: IComponentProps) {
  const isCurrentModule = isAdminRoute(props.url, "rbac");
  const isOverviewRoute = getAdminRoutePath(props.url) === "/rbac";

  if (!isCurrentModule) {
    return null;
  }

  return (
    <main className="flex-1 overflow-auto bg-background p-6">
      <div className="mx-auto max-w-7xl space-y-4">
        {isOverviewRoute ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Link
              className="rounded-md border p-4 font-semibold hover:bg-muted"
              href={
                ADMIN_BASE_PATH +
                "/rbac/subjects-to-billing-module-transactions"
              }
            >
              Subject transactions
            </Link>
            <Action
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Identity
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Permission
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Role
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Subject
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

        {isAdminRoute(
          props.url,
          "rbac",
          "subjects-to-billing-module-transactions",
        ) && <SubjectTransactions />}
        <Action
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Identity
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Permission
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Role
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Subject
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
