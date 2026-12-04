"use client";

import { memo, useState } from "react";
import Link from "next/link";
import { Button } from "@sps/shared-ui-shadcn";
import { ADMIN_BASE_PATH, UUID_VALUE_REGEX } from "@sps/shared-utils";
import { AdditionalRelations } from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";
import type { WorkflowResource } from "./resources";
import { useAdminRecords as useFunnel } from "@sps/crm/models/funnel/sdk/client";
import { useAdminRecords as useStage } from "@sps/crm/models/stage/sdk/client";
import { useAdminRecords as useTask } from "@sps/crm/models/task/sdk/client";
import { useAdminRecords as useFunnelsToStages } from "@sps/crm/relations/funnels-to-stages/sdk/client";
import { useAdminRecords as useFunnelsToTasks } from "@sps/crm/relations/funnels-to-tasks/sdk/client";
import { useAdminRecords as useTasksToStages } from "@sps/crm/relations/tasks-to-stages/sdk/client";
import { useAdminRecords as useFunnelsToEcommerceModuleStoresToProducts } from "@sps/crm/relations/funnels-to-ecommerce-module-stores-to-products/sdk/client";
import { useAdminRecords as useTasksToEcommerceModuleStoresToProducts } from "@sps/crm/relations/tasks-to-ecommerce-module-stores-to-products/sdk/client";
import { useAdminRecords as useTasksToEcommerceModuleOrders } from "@sps/crm/relations/tasks-to-ecommerce-module-orders/sdk/client";

import { useAdminRecords as useTaskTransactions } from "@sps/crm/relations/tasks-to-billing-module-transactions/sdk/client";

import { useAdminRecords as useEventTransactions } from "@sps/crm/relations/tasks-to-stages-to-billing-module-transactions/sdk/client";

const readers = {
  "tasks-to-stages-to-billing-module-transactions": useEventTransactions,
  "tasks-to-billing-module-transactions": useTaskTransactions,
  funnel: useFunnel,
  stage: useStage,
  task: useTask,
  "funnels-to-stages": useFunnelsToStages,
  "funnels-to-tasks": useFunnelsToTasks,
  "tasks-to-stages": useTasksToStages,
  "funnels-to-ecommerce-module-stores-to-products":
    useFunnelsToEcommerceModuleStoresToProducts,
  "tasks-to-ecommerce-module-stores-to-products":
    useTasksToEcommerceModuleStoresToProducts,
  "tasks-to-ecommerce-module-orders": useTasksToEcommerceModuleOrders,
} satisfies Record<WorkflowResource, unknown>;

const columns = {
  "tasks-to-stages-to-billing-module-transactions": [
    "taskToStageId",
    "transactionId",
  ],
  "tasks-to-billing-module-transactions": [
    "taskId",
    "transactionId",
    "stageId",
    "budget",
    "runBudget",
  ],
  funnel: ["name", "kind", "storeId"],
  stage: ["name", "key"],
  task: ["status", "stageId", "funnelId"],
  "funnels-to-stages": ["funnelId", "stageId", "position"],
  "funnels-to-tasks": ["funnelId", "taskId"],
  "tasks-to-stages": ["taskId", "stageId", "revision"],
  "funnels-to-ecommerce-module-stores-to-products": ["funnelId", "offerId"],
  "tasks-to-ecommerce-module-stores-to-products": ["taskId", "offerId"],
  "tasks-to-ecommerce-module-orders": ["taskId", "orderId"],
} satisfies Record<WorkflowResource, string[]>;

const pageSize = 25;

interface IWorkflowTableProps {
  language: string;
  resource: WorkflowResource;
}

interface IWorkflowDetailProps {
  language: string;
  resource: WorkflowResource;
  id: string;
}

interface IWorkflowRowProps {
  row: { id: string };
  columns: readonly string[];
  recordsPath: string;
}

function workflowPath(language: string, resource: WorkflowResource) {
  return `/${language}${ADMIN_BASE_PATH}/crm/${resource}`;
}

const WorkflowRow = memo(function WorkflowRow({
  row,
  columns,
  recordsPath,
}: IWorkflowRowProps) {
  return (
    <tr className="border-b align-top">
      <td className="px-3 py-2">
        <Link
          className="break-all font-mono text-primary underline underline-offset-2"
          href={`${recordsPath}/${row.id}`}
        >
          {row.id}
        </Link>
        <details>
          <summary className="cursor-pointer">Record data</summary>
          <pre className="mt-2 max-w-md whitespace-pre-wrap break-all text-xs">
            {JSON.stringify(row, null, 2)}
          </pre>
        </details>
      </td>
      {columns.map((column) => (
        <td className="px-3 py-2" key={column}>
          {String(Reflect.get(row, column) ?? "—")}
        </td>
      ))}
    </tr>
  );
});

export function WorkflowTable({ language, resource }: IWorkflowTableProps) {
  const [page, setPage] = useState(0);
  const useRecords = readers[resource];
  const query = useRecords({
    params: {
      limit: pageSize + 1,
      offset: page * pageSize,
      orderBy: { and: [{ column: "id", method: "asc" }] },
    },
  });
  const rows = query.data ?? [];
  const recordsPath = workflowPath(language, resource);
  return (
    <section className="grid min-w-0 gap-3" aria-label={resource}>
      <h2 className="break-words text-lg font-semibold">{resource}</h2>
      {query.isPending && <p role="status">Loading…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {query.isSuccess && !rows.length && <p>No records</p>}
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {["id", ...columns[resource]].map((column) => (
                  <th scope="col" key={column} className="border-b px-3 py-2">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, pageSize).map((row) => (
                <WorkflowRow
                  key={row.id}
                  row={row}
                  columns={columns[resource]}
                  recordsPath={recordsPath}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(page > 0 || rows.length > pageSize) && (
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            disabled={rows.length <= pageSize}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </section>
  );
}

function WorkflowDetailRecord({
  language,
  resource,
  id,
}: IWorkflowDetailProps) {
  const useRecords = readers[resource];
  const query = useRecords({
    params: {
      filters: { and: [{ column: "id", method: "eq", value: id }] },
      limit: 1,
    },
  });

  if (query.isPending) {
    return <p role="status">Loading record…</p>;
  }
  const error = query.error as (Error & { status?: number }) | null;
  const accessDenied = error?.status === 401 || error?.status === 403;
  const record = query.data?.[0];
  if (query.isError && (accessDenied || !record)) {
    return <p role="alert">Couldn’t load the record.</p>;
  }
  if (!record) {
    return <p>Record not found.</p>;
  }

  return (
    <>
      {query.isError && <p role="alert">Couldn’t refresh the record.</p>}
      <div className="grid gap-3 rounded-md border p-4">
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {columns[resource].map((column) => (
            <div key={column} className="min-w-0">
              <dt className="text-sm text-muted-foreground">{column}</dt>
              <dd className="break-words text-sm font-medium">
                {String(Reflect.get(record, column) ?? "—")}
              </dd>
            </div>
          ))}
        </dl>
        <details>
          <summary className="cursor-pointer text-sm">Record data</summary>
          <pre className="mt-2 whitespace-pre-wrap break-all text-xs">
            {JSON.stringify(record, null, 2)}
          </pre>
        </details>
      </div>
      <AdditionalRelations
        module="crm"
        name={resource}
        id={record.id}
        language={language}
      />
    </>
  );
}

export function WorkflowDetail(props: IWorkflowDetailProps) {
  const { language, resource, id } = props;
  const resourceLabel = resource.replaceAll("-", " ");
  const title = resourceLabel.charAt(0).toUpperCase() + resourceLabel.slice(1);
  const listLabel = resourceLabel === resource ? `${resource}s` : resourceLabel;

  return (
    <section className="grid min-w-0 gap-6" aria-label={title}>
      <header className="grid gap-2">
        <Link
          href={workflowPath(language, resource)}
          className="w-fit text-sm text-muted-foreground hover:underline"
        >
          Back to {listLabel}
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="break-all font-mono text-sm text-muted-foreground">
          {id}
        </p>
      </header>
      {UUID_VALUE_REGEX.test(id) ? (
        <WorkflowDetailRecord language={language} resource={resource} id={id} />
      ) : (
        <p>Record not found.</p>
      )}
    </section>
  );
}
