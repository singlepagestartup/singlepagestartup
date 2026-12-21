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
import { renderLinkedSubject } from "./subject/admin-v2-form/ClientComponent";
import { Component as Widget } from "./widget";
import { Component as SubjectTransactions } from "../../admin/subjects-to-billing-module-transactions/Component";
import { Component as Execution } from "@sps/rbac/models/execution/frontend/component";
import { RecordSheet } from "@sps/shared-frontend-components/singlepage/admin-v2/form/RecordSheet";
import { route as executionRoute } from "@sps/rbac/models/execution/sdk/model";
import { Component as AdminCard } from "@sps/shared-frontend-components/singlepage/admin-v2/card/Component";

export function Component(props: IComponentProps) {
  const isCurrentModule = isAdminRoute(props.url, "rbac");
  const isOverviewRoute = getAdminRoutePath(props.url) === "/rbac";

  if (!isCurrentModule && !props.showExecutions) {
    return null;
  }

  return (
    <main className="flex-1 overflow-auto bg-background p-6">
      <div className="mx-auto max-w-7xl space-y-4">
        {isOverviewRoute ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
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
            {props.executionListHref && (
              <AdminCard
                variant="admin-v2-card"
                language={props.language}
                isServer={props.isServer}
                type="model"
                module="rbac"
                name="execution"
                apiRoute={executionRoute}
                href={props.executionListHref}
                showCount={false}
              />
            )}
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

        {props.showExecutions &&
          (props.executionId && !props.executionListHref ? (
            <Execution
              language={props.language}
              isServer={false}
              variant="admin-v2-details"
              executionId={props.executionId}
              billingModuleTransactionHref={props.billingModuleTransactionHref}
              subjectAdminForm={renderLinkedSubject}
            />
          ) : (
            <>
              <Execution
                language={props.language}
                isServer={false}
                variant="admin-v2-table"
                executionHref={props.executionHref}
                billingModuleTransactionHref={
                  props.billingModuleTransactionHref
                }
                subjectAdminForm={renderLinkedSubject}
              />
              {props.executionId && props.executionListHref && (
                <RecordSheet
                  listHref={props.executionListHref}
                  title="Edit Execution"
                >
                  <Execution
                    language={props.language}
                    isServer={false}
                    variant="admin-v2-form"
                    data={{ id: props.executionId }}
                    billingModuleTransactionHref={
                      props.billingModuleTransactionHref
                    }
                    subjectAdminForm={renderLinkedSubject}
                  />
                </RecordSheet>
              )}
            </>
          ))}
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
