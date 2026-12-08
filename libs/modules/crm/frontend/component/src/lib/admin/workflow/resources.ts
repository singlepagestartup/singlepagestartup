export const workflowModels = ["funnel", "stage", "task"] as const;
export type WorkflowModel = (typeof workflowModels)[number];

export const workflowRelations = [
  "funnels-to-stages",
  "funnels-to-tasks",
  "tasks-to-stages",
  "funnels-to-ecommerce-module-stores-to-products",
  "tasks-to-ecommerce-module-stores-to-products",
  "tasks-to-ecommerce-module-orders",
  "tasks-to-stages-to-billing-module-transactions",
] as const;

export type WorkflowRelation = (typeof workflowRelations)[number];
