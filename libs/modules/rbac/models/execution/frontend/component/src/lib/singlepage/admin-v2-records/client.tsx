"use client";

import { memo, useCallback, useMemo, type ReactNode } from "react";
import Link from "next/link";
import { RecordSheet } from "@sps/shared-frontend-components/singlepage/admin-v2/form/RecordSheet";
import { z } from "zod";
import { Badge } from "@sps/shared-ui-shadcn";
import { type IReadOnlyTableColumn } from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import { PaginatedTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/paginated";
import { TableRowSelection } from "@sps/shared-frontend-components/singlepage/admin-v2/table/TableRowSelection";
import { Component as Table } from "@sps/shared-frontend-components/singlepage/admin-v2/table/Component";
import { Component as TableRow } from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Component";
import { RowFields } from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Fields";
import { RecordFields } from "@sps/shared-frontend-components/singlepage/admin-v2/form/RecordFields";
import {
  api,
  Provider,
  useAdminRecords,
} from "@sps/rbac/models/execution/sdk/client";
import { route, type IModel } from "@sps/rbac/models/execution/sdk/model";
import { Component as Execution } from "@sps/rbac/models/execution/frontend/component";
import {
  invalidateRouteQueries,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { Component as SubjectsToExecutions } from "@sps/rbac/relations/subjects-to-executions/frontend/component";
import { Component as ExecutionsToCrmModuleTasksToStages } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/frontend/component";
import { Component as ExecutionsToBillingModuleTransactions } from "@sps/rbac/relations/executions-to-billing-module-transactions/frontend/component";
import { Component as ChildComponent } from "./ClientComponent";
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
            className="break-all font-mono hover:underline"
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

function previewExecution(record: IModel, language: string) {
  return (
    <RecordFields
      record={{
        executionId: record.id,
        step: record.stepKey,
        model: record.model,
        decisionInput: record.decisionInput,
        result: record.result,
      }}
      labels={{ executionId: "Execution ID", decisionInput: "Decision input" }}
      language={language}
    />
  );
}

interface IExecutionRowProps {
  record: IModel;
  language: string;
  columns: IReadOnlyTableColumn<IModel>[];
  editForm: (props: { data?: IModel }) => ReactNode;
  onDelete: (id: string) => Promise<unknown>;
}

const ExecutionRow = memo(function ExecutionRow({
  record,
  language,
  columns,
  editForm,
  onDelete,
}: IExecutionRowProps) {
  const preview = useCallback(
    (row: IModel) => previewExecution(row, language),
    [language],
  );
  const remove = useCallback(() => onDelete(record.id), [onDelete, record.id]);
  return (
    <TableRow
      module="rbac"
      name="execution"
      type="model"
      isServer={false}
      language={language}
      variant="admin-v2-table-row"
      data={record}
      preview={preview}
      adminForm={editForm}
      onDelete={remove}
      getDeleteErrorMessage={mutationMessage}
    >
      <RowFields
        fields={columns.map(({ label, cell }) => ({
          label,
          value: cell(record),
        }))}
      />
    </TableRow>
  );
});

function mutationMessage(error: unknown) {
  return error instanceof Error ? error.message : undefined;
}

function ExecutionList({
  executionHref,
  language,
  subjectAdminForm,
  billingModuleTransactionHref,
}: Pick<
  IComponentProps,
  | "language"
  | "executionHref"
  | "subjectAdminForm"
  | "billingModuleTransactionHref"
>) {
  const columns = useMemo(
    () => executionColumns(language, executionHref),
    [language, executionHref],
  );
  const { mutateAsync } = api.delete();
  const onDelete = useCallback(
    async (id: string) => {
      const result = await mutateAsync({ id });
      await invalidateRouteQueries(queryClient, route);
      return result;
    },
    [mutateAsync],
  );
  const editForm = useCallback(
    ({ data }: { data?: IModel }) => (
      <Execution
        variant="admin-v2-form"
        isServer={false}
        language={language}
        data={data}
        subjectAdminForm={subjectAdminForm}
        billingModuleTransactionHref={billingModuleTransactionHref}
      />
    ),
    [language, subjectAdminForm, billingModuleTransactionHref],
  );
  return (
    <PaginatedTable
      language={language}
      module="rbac"
      name="execution"
      type="model"
      isServer={false}
      renderRows={(rows) => (
        <Table
          variant="admin-v2-table"
          isServer={false}
          language={language}
          data={rows}
        >
          <TableRowSelection
            rowIds={rows.map((row) => row.id)}
            onDelete={onDelete}
            getDeleteErrorMessage={mutationMessage}
          />
          {rows.map((record) => (
            <ExecutionRow
              key={record.id}
              record={record}
              language={language}
              columns={columns}
              editForm={editForm}
              onDelete={onDelete}
            />
          ))}
          {rows.length === 0 && (
            <p className="text-sm text-muted-foreground">No records</p>
          )}
        </Table>
      )}
      adminForm={editForm}
      useRecords={api.find}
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

  if (query.status === "error") {
    return <p role="alert">Couldn’t load the execution.</p>;
  }

  const execution = query.data?.find((row) => row.id === executionId);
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

function Records({
  executionHref,
  executionId,
  executionListHref,
  language,
  subjectAdminForm,
  billingModuleTransactionHref,
}: IComponentProps) {
  const formProps = {
    language,
    subjectAdminForm,
    billingModuleTransactionHref,
  };
  const form =
    executionId &&
    (idSchema.safeParse(executionId).success ? (
      <ExecutionDetail
        key={executionId}
        executionId={executionId}
        {...formProps}
      />
    ) : (
      <p>Execution not found.</p>
    ));
  if (executionId && !executionListHref) {
    return form;
  }
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h1 className="text-3xl font-bold tracking-tight">Execution</h1>
      <ExecutionList {...formProps} executionHref={executionHref} />
      {form && executionListHref && (
        <RecordSheet listHref={executionListHref} title="Edit Execution">
          <Execution
            variant="admin-v2-form"
            isServer={false}
            language={language}
            data={{ id: executionId! }}
            subjectAdminForm={subjectAdminForm}
            billingModuleTransactionHref={billingModuleTransactionHref}
          />
        </RecordSheet>
      )}
    </div>
  );
}

export function Component(props: IComponentProps) {
  return (
    <Provider>
      <Records {...props} />
    </Provider>
  );
}
