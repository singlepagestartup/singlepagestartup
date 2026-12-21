"use client";

import { z } from "zod";
import { api, Provider } from "@sps/rbac/models/execution/sdk/client";
import { Component as Execution } from "@sps/rbac/models/execution/frontend/component";
import { Component as SubjectsToExecutions } from "@sps/rbac/relations/subjects-to-executions/frontend/component";
import { Component as ExecutionsToCrmModuleTasksToStages } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/frontend/component";
import { Component as ExecutionsToBillingModuleTransactions } from "@sps/rbac/relations/executions-to-billing-module-transactions/frontend/component";
import { Component as ChildComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

function ExecutionDetail({
  executionId,
  language,
  subjectAdminForm,
  billingModuleTransactionHref,
}: IComponentProps) {
  const query = api.findById({ id: executionId });

  if (query.isPending) {
    return <p role="status">Loading execution…</p>;
  }

  if (query.status === "error") {
    return <p role="alert">Couldn’t load the execution.</p>;
  }

  const execution = query.data;
  if (!execution) {
    return <p>Execution not found.</p>;
  }

  const relationApiProps = {
    params: {
      filters: {
        and: [
          {
            column: "executionId",
            method: "eq",
            value: execution.id,
          },
        ],
      },
    },
  } satisfies Extract<
    Parameters<typeof ExecutionsToCrmModuleTasksToStages>[0],
    { variant: "find" }
  >["apiProps"];

  return (
    <ChildComponent
      execution={execution}
      language={language}
      subjects={
        <SubjectsToExecutions
          language={language}
          variant="find"
          isServer={false}
          show="subject"
          leftModelAdminFormLabel="Subject"
          leftModelAdminForm={subjectAdminForm}
          rightModelAdminFormLabel="Execution"
          rightModelAdminForm={({ data }) =>
            data && (
              <Execution
                language={language}
                variant="admin-v2-details"
                isServer={false}
                executionId={data.executionId}
                subjectAdminForm={subjectAdminForm}
                billingModuleTransactionHref={billingModuleTransactionHref}
              />
            )
          }
          apiProps={relationApiProps}
        />
      }
      crmModuleTaskStages={
        <ExecutionsToCrmModuleTasksToStages
          language={language}
          variant="find"
          isServer={false}
          apiProps={relationApiProps}
        />
      }
      billingModuleTransactions={
        <ExecutionsToBillingModuleTransactions
          language={language}
          billingModuleTransactionHref={billingModuleTransactionHref}
          variant="find"
          isServer={false}
          apiProps={relationApiProps}
        />
      }
    />
  );
}

export function Component(props: IComponentProps) {
  if (!z.uuid().safeParse(props.executionId).success) {
    return <p>Execution not found.</p>;
  }
  return (
    <Provider>
      <ExecutionDetail key={props.executionId} {...props} />
    </Provider>
  );
}
