"use client";

import { useMemo } from "react";
import Link from "next/link";
import { z } from "zod";
import { Badge } from "@sps/shared-ui-shadcn";
import {
  ReadOnlyTable,
  type IReadOnlyTableColumn,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import { useAdminRecords } from "@sps/rbac/models/execution/sdk/client";
import type { IModel } from "@sps/rbac/models/execution/sdk/model";
import { Component as SubjectsToExecutions } from "@sps/rbac/relations/subjects-to-executions/frontend/component";
import { Component as ExecutionsToCrmModuleTasksToStages } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/frontend/component";
import { Component as ExecutionsToBillingModuleTransactions } from "@sps/rbac/relations/executions-to-billing-module-transactions/frontend/component";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps } from "./interface";

const idSchema = z.uuid();

const listApiProps = {
  params: {
    orderBy: {
      and: [
        { column: "createdAt", method: "desc" },
        { column: "id", method: "desc" },
      ],
    },
  },
} satisfies NonNullable<Parameters<typeof useAdminRecords>[0]>;

function executionColumns(
  language: string,
  executionHref?: IComponentProps["executionHref"],
): IReadOnlyTableColumn<IModel>[] {
  return [
    {
      label: "Execution ID",
      cell: ({ id }) =>
        executionHref ? (
          <Link
            className="font-mono text-xs text-primary underline underline-offset-2"
            href={executionHref(id)}
          >
            {id}
          </Link>
        ) : (
          id
        ),
    },
    { label: "Step", cell: (row) => row.stepKey },
    {
      label: "State",
      cell: (row) => (
        <Badge variant="outline" className="capitalize">
          {row.state}
        </Badge>
      ),
    },
    { label: "Provider", cell: (row) => row.provider },
    { label: "Model", cell: (row) => row.model },
    {
      label: "Created",
      cell: (row) => new Date(row.createdAt).toLocaleString(language),
    },
  ];
}

function ExecutionList({
  language,
  executionHref,
}: Pick<IComponentProps, "language" | "executionHref">) {
  const columns = useMemo(
    () => executionColumns(language, executionHref),
    [language, executionHref],
  );
  return (
    <ReadOnlyTable
      language={language}
      module="rbac"
      name="execution"
      type="model"
      isServer={false}
      columns={columns}
      useRecords={useAdminRecords}
      apiProps={listApiProps}
      searchableFields={[
        { column: "id", match: "uuid" },
        { column: "stepKey", match: "text" },
        { column: "state", match: "exact" },
        { column: "provider", match: "text" },
        { column: "model", match: "text" },
      ]}
    />
  );
}

interface IExecutionDetailProps extends Pick<
  IComponentProps,
  "subjectAdminForm" | "billingModuleTransactionHref"
> {
  language: string;
  executionId: string;
}

function ExecutionDetail({
  executionId,
  language,
  subjectAdminForm,
  billingModuleTransactionHref,
}: IExecutionDetailProps) {
  const query = useAdminRecords({
    params: {
      filters: { and: [{ column: "id", method: "eq", value: executionId }] },
      limit: 1,
    },
  });

  if (query.isPending) {
    return <p role="status">Loading execution…</p>;
  }

  if (query.isError) {
    return <p role="alert">Couldn’t load the execution.</p>;
  }

  const execution = query.data?.[0];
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
  } satisfies Parameters<
    typeof ExecutionsToCrmModuleTasksToStages
  >[0]["apiProps"];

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
              <ExecutionDetail
                language={language}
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

export function Component({
  executionId,
  language,
  subjectAdminForm,
  executionListHref,
  executionHref,
  billingModuleTransactionHref,
}: IComponentProps) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {executionId && executionListHref && (
        <Link
          className="w-fit text-sm text-primary underline underline-offset-2"
          href={executionListHref}
        >
          All executions
        </Link>
      )}
      <h1 className="text-3xl font-bold tracking-tight">
        {executionId ? "Execution" : "Executions"}
      </h1>
      {!executionId ? (
        <ExecutionList language={language} executionHref={executionHref} />
      ) : idSchema.safeParse(executionId).success ? (
        <ExecutionDetail
          key={executionId}
          language={language}
          executionId={executionId}
          subjectAdminForm={subjectAdminForm}
          billingModuleTransactionHref={billingModuleTransactionHref}
        />
      ) : (
        <p>Execution not found.</p>
      )}
    </div>
  );
}
