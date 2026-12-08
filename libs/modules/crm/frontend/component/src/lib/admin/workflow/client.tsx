"use client";

import { useCallback } from "react";
import type { ISpsComponentBase } from "@sps/ui-adapter";
import { ReadOnlyForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/read-only";
import { useAdminRecords as useFunnelsToStages } from "@sps/crm/relations/funnels-to-stages/sdk/client";
import { useAdminRecords as useFunnelsToTasks } from "@sps/crm/relations/funnels-to-tasks/sdk/client";
import { useAdminRecords as useTasksToStages } from "@sps/crm/relations/tasks-to-stages/sdk/client";
import { useAdminRecords as useFunnelsToEcommerceModuleStoresToProducts } from "@sps/crm/relations/funnels-to-ecommerce-module-stores-to-products/sdk/client";
import { useAdminRecords as useTasksToEcommerceModuleStoresToProducts } from "@sps/crm/relations/tasks-to-ecommerce-module-stores-to-products/sdk/client";
import { useAdminRecords as useTasksToEcommerceModuleOrders } from "@sps/crm/relations/tasks-to-ecommerce-module-orders/sdk/client";
import { useAdminRecords as useEventTransactions } from "@sps/crm/relations/tasks-to-stages-to-billing-module-transactions/sdk/client";
import { workflowModelComponents } from "./models";
import type { WorkflowModel, WorkflowRelation } from "./resources";

interface IWorkflowTableProps {
  language: string;
  resource: WorkflowModel;
}

export function WorkflowTable({ language, resource }: IWorkflowTableProps) {
  const Model = workflowModelComponents[resource];
  const detailsForm = useCallback(
    ({ data, language }: ISpsComponentBase & { data?: { id: string } }) =>
      data && (
        <Model
          variant="admin-v2-form"
          language={language}
          isServer={false}
          data={{ id: data.id }}
        />
      ),
    [Model],
  );

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-3xl font-bold tracking-tight capitalize">
        {resource}
      </h1>
      <Model
        variant="admin-v2-table"
        language={language}
        isServer={false}
        detailsForm={detailsForm}
      />
    </div>
  );
}

const readers = {
  "funnels-to-stages": useFunnelsToStages,
  "funnels-to-tasks": useFunnelsToTasks,
  "tasks-to-stages": useTasksToStages,
  "funnels-to-ecommerce-module-stores-to-products":
    useFunnelsToEcommerceModuleStoresToProducts,
  "tasks-to-ecommerce-module-stores-to-products":
    useTasksToEcommerceModuleStoresToProducts,
  "tasks-to-ecommerce-module-orders": useTasksToEcommerceModuleOrders,
  "tasks-to-stages-to-billing-module-transactions": useEventTransactions,
} satisfies Record<WorkflowRelation, unknown>;

const fields = {
  "funnels-to-stages": ["funnelId", "stageId", "position"],
  "funnels-to-tasks": ["funnelId", "taskId", "variant"],
  "tasks-to-stages": ["taskId", "stageId", "variant", "revision"],
  "funnels-to-ecommerce-module-stores-to-products": ["funnelId", "offerId"],
  "tasks-to-ecommerce-module-stores-to-products": [
    "taskId",
    "offerId",
    "variant",
  ],
  "tasks-to-ecommerce-module-orders": ["taskId", "orderId", "variant"],
  "tasks-to-stages-to-billing-module-transactions": [
    "taskToStageId",
    "transactionId",
    "variant",
  ],
} satisfies Record<WorkflowRelation, string[]>;

interface IWorkflowRelationDetailProps {
  id: string;
  language: string;
  resource: WorkflowRelation;
}

export function WorkflowRelationDetail({
  id,
  language,
  resource,
}: IWorkflowRelationDetailProps) {
  const label = resource.replaceAll("-", " ");
  return (
    <ReadOnlyForm<{ id: string }>
      id={id}
      language={language}
      module="crm"
      name={resource}
      type="relation"
      title={label.charAt(0).toUpperCase() + label.slice(1)}
      columns={fields[resource].map((field) => ({
        label: field,
        cell: (record) => String(Reflect.get(record, field) ?? "—"),
      }))}
      useRecords={readers[resource]}
    />
  );
}
